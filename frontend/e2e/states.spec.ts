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
  code,
  compiled,
  expect,
  saved,
  test,
} from "./helpers";

test("sign-in and profile problems are explained", async ({ page }) => {
  await page.goto("/");
  await fail(page, /accounts:signInWithIdp/, 503, "x");
  await page.getByRole("button", { name: "Continue with Google" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Google sign-in did not work.");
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
  await fail(page, /v1\/templates$/, 503, "x", "The server is busy.");
  await page.reload();
  await expect(problem(page)).toContainText("The server is busy.");
  await recover(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: /^Classic/ })).toBeVisible();
});

test("a failed sort keeps the pasted text", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  await fail(page, /sections\/sort/, 503, "ai_busy", "AI is busy. Try again in a minute.");
  await page.getByLabel("Paste your whole history").fill(HISTORY);
  await page.getByRole("button", { name: "AI add to sections" }).click();
  await expect(problem(page)).toContainText("AI is busy.");
  await expect(page.getByLabel("Paste your whole history")).toHaveValue(HISTORY);
});

test("a failed save keeps the text and saves later", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  await fail(page, /sections\/education/, 503, "x", "The server is busy.");
  const text = page.getByLabel("Education", { exact: true });
  await text.fill("### B.E. | Campus | 2028");
  await expect(problem(page)).toContainText("Your text is still here.");
  await recover(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await saved(page);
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
  await saved(page);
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

for (const [choice, kept, lost] of [
  ["Use the other one", "from the other tab", "mine"],
  ["Keep mine", "mine", "from the other tab"],
] as const)
  test(`two tabs changed the same resume: ${choice}`, async ({ page, context }) => {
    await signUp(page);
    await openEditor(page);
    const other = await context.newPage();
    await other.goto(page.url());
    await compiled(other);
    await code(other).click();
    await other.keyboard.type("% from the other tab");
    await expect(other.getByText("Changed, not compiled")).toBeVisible();
    await code(page).click();
    await page.keyboard.type("% mine");
    await expect(problem(page)).toContainText("changed in another tab or device");
    await shot(page, "conflict");
    await page.getByRole("button", { name: choice }).click();
    await compiled(page);
    await page.reload();
    await compiled(page);
    await expect(code(page)).toContainText(`% ${kept}`);
    await expect(code(page)).not.toContainText(`% ${lost}`);
  });

test("missing pages and resumes lead somewhere useful", async ({ page }) => {
  await signUp(page);
  await page.goto("/editor?id=nope");
  await expect(page.getByRole("heading", { name: "That resume was not found" })).toBeVisible();
  await page.goto("/nothing-here");
  await expect(page.getByRole("heading", { name: "This page does not exist" })).toBeVisible();
});

test("a sleeping server is waited for", async ({ page }) => {
  await signUp(page);
  let asleep = true;
  await page.route("**/health", (route) =>
    asleep
      ? route.fulfill({ status: 503, contentType: "text/html", body: "Service waking up" })
      : route.continue(),
  );
  await page.reload();
  await expect(page.getByText("Starting the server")).toBeVisible();
  await shot(page, "starting");
  asleep = false;
  await expect(page.getByRole("button", { name: /^Classic/ })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("Starting the server")).toHaveCount(0);
});

test("the PDF maker is waited for", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await fail(page, /\/compile/, 503, "compiler_starting");
  await page.reload();
  await expect(page.getByText("Starting the server.")).toBeVisible();
  await recover(page);
  await compiled(page);
});

test("an expired sign-in is renewed without anyone noticing", async ({ page }) => {
  await signUp(page);
  let refused = 0;
  await page.route(/v1\/templates$/, async (route) => {
    if (route.request().method() === "GET" && !refused++)
      return route.fulfill({
        status: 401,
        headers: { "access-control-allow-origin": "http://localhost:3100" },
        json: { error: { code: "sign_in_required", message: "Please sign in again." } },
      });
    return route.continue();
  });
  await page.reload();
  await expect(page.getByRole("button", { name: /^Classic/ })).toBeVisible();
  expect(refused).toBe(2);
});

test("text typed before a crash comes back and is saved", async ({ page, context }) => {
  await signUp(page);
  await openEditor(page);
  await fail(page, /resumes\/\w+$/, 503, "x", "The server is busy.");
  await code(page).click();
  await page.keyboard.type("% almost lost");
  await expect(problem(page)).toContainText("Your changes are still here.");
  const address = page.url();
  await page.close();
  const again = await context.newPage();
  await again.goto(address);
  await compiled(again);
  await expect(code(again)).toContainText("% almost lost");
  await again.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith("texume-draft"))
      .forEach((key) => localStorage.removeItem(key)),
  );
  await again.reload();
  await compiled(again);
  await expect(code(again)).toContainText("% almost lost"); // now from the server
});

test("a save whose answer got lost is not a conflict", async ({ page }) => {
  await signUp(page);
  await page.goto("/my-details");
  let lose = true;
  await page.route(/sections\/education/, async (route) => {
    if (route.request().method() !== "PUT" || !lose) return route.continue();
    lose = false;
    await route.fetch(); // the backend saves it
    await route.abort();
  });
  await page.getByLabel("Education", { exact: true }).fill("### B.E. | Campus | 2028");
  await expect(problem(page)).toContainText("could not be reached");
  await page.getByRole("button", { name: "Try again" }).click();
  await saved(page);
  await expect(problem(page)).toHaveCount(0);
});

test("the next person on this computer sees nothing of the last one", async ({ page, context }) => {
  await signUp(page);
  await openEditor(page);
  const resume = page.url();
  await page.goto("/my-details");
  await page.getByLabel("Paste your whole history").fill("My private notes");
  await page.reload();
  await expect(page.getByLabel("Paste your whole history")).toHaveValue("My private notes");
  const other = await context.newPage();
  await other.goto("/templates");
  await other.getByRole("button", { name: /^Account/ }).click();
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/3100\/$/); // the first tab is signed out too
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith("texume-draft")),
    ),
  ).toEqual([]);

  await page.evaluate(() =>
    localStorage.setItem("texume-emulator-email", `x${Date.now()}@example.com`),
  );
  await signUp(page);
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toHaveCount(0);
  await page.goto("/my-details");
  await expect(page.getByLabel("Paste your whole history")).toHaveValue("");
  await page.goto(resume);
  await expect(page.getByRole("heading", { name: "That resume was not found" })).toBeVisible();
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
