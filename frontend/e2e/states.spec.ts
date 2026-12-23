import { expect, test } from "@playwright/test";
import {
  addDetails,
  fail,
  HISTORY,
  noSidewaysScroll,
  problem,
  openEditor,
  recover,
  shot,
  signUp,
} from "./helpers";

test("sign-in and profile problems are explained", async ({ page }) => {
  await page.goto("/");
  await fail(page, "signIn", 503, "x", "Google sign-in is not available.");
  await page.getByRole("button", { name: "Continue with Google" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Google sign-in is not available.");
  await recover(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel("Email").fill("nope");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByLabel("Profile name")).toBeFocused();
  await expect(page.getByText("Add your profile name")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  await shot(page, "profile-errors");
});

test("lists that fail to load can be tried again", async ({ page }) => {
  await signUp(page);
  await expect(
    page.getByRole("link", { name: "My details" }).filter({ visible: true }),
  ).toHaveCount(1);
  await fail(page, "templates", 503, "x", "The server is busy.");
  await page.reload();
  await expect(problem(page)).toContainText("The server is busy.");
  await recover(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: /^Classic/ })).toBeVisible();
});

test("a failed sort keeps the pasted text", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  await fail(page, "sort", 503, "ai_busy", "AI is busy. Try again in a minute.");
  await page.getByLabel("Paste your whole history").fill(HISTORY);
  await page.getByRole("button", { name: "AI add to sections" }).click();
  await expect(problem(page)).toContainText("AI is busy.");
  await expect(page.getByLabel("Paste your whole history")).toHaveValue(HISTORY);
});

test("a failed save keeps the text and saves later", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  await fail(page, "saveSection", 503, "x", "The server is busy.");
  const text = page.getByLabel("Education", { exact: true });
  await text.fill("### B.E. | Campus | 2028");
  await expect(problem(page)).toContainText("Your text is still here.");
  await recover(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(text).toHaveValue("### B.E. | Campus | 2028");
});

test("typing offline is saved when the connection returns", async ({ page, context }) => {
  await signUp(page);
  await page.goto("/my-details");
  await expect(page.getByLabel("Education", { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByLabel("Education", { exact: true }).fill("### Offline | Campus | 2028");
  await expect(problem(page)).toContainText("You are offline.");
  await context.setOffline(false);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
});

test("closing a screen straight after typing still saves", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  await page.getByLabel("Education", { exact: true }).fill("### Quick | Campus | 2028");
  await page.getByRole("link", { name: "Close my details" }).click();
  await page.waitForTimeout(700);
  await page.goto("/my-details");
  await expect(page.getByLabel("Education", { exact: true })).toHaveValue(
    "### Quick | Campus | 2028",
  );
});

test("a change from another tab offers a reload", async ({ page, context }) => {
  await signUp(page);
  await openEditor(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("status").filter({ hasText: /^Compiled$/ })).toBeVisible();
  await other.getByRole("textbox", { name: "LaTeX code" }).click();
  await other.keyboard.type("% from the other tab");
  await expect(other.getByText("Changed, not compiled")).toBeVisible();
  await page.getByRole("textbox", { name: "LaTeX code" }).click();
  await page.keyboard.type("% mine");
  await expect(problem(page)).toContainText("another tab");
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.getByRole("textbox", { name: "LaTeX code" })).toContainText(
    "from the other tab",
  );
});

test("missing pages and resumes lead somewhere useful", async ({ page }) => {
  await signUp(page);
  await page.goto("/editor?id=nope");
  await expect(page.getByRole("heading", { name: "That resume was not found" })).toBeVisible();
  await page.goto("/nothing-here");
  await expect(page.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
});

test("a slow start says the server is waking up", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("texume-demo-delay", "6000"));
  await page.goto("/templates");
  await expect(page.getByText("Starting the server")).toBeVisible({ timeout: 8000 });
  await shot(page, "starting");
});

test("AI fill with no details points to My details", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await expect(page.getByRole("link", { name: "Add my details" })).toBeVisible();
});

test("nothing scrolls sideways between 360 and 1440 wide", async ({ page }) => {
  await signUp(page);
  await addDetails(page);
  await openEditor(page);
  const editor = new URL(page.url());
  const paths = [
    "/",
    "/create-profile",
    "/templates",
    "/my-details",
    editor.pathname + editor.search,
    `/ai-fill${editor.search}`,
  ];
  for (const width of [360, 600, 768, 950, 1440])
    for (const path of paths) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await page.waitForTimeout(350);
      await test.step(`${path} at ${width}`, () => noSidewaysScroll(page));
    }
});

test("the main screens work from the keyboard", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  await expect(page.getByRole("heading", { name: "My details" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/templates/);
  const account = page.getByRole("button", { name: /^Account/ });
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
});
