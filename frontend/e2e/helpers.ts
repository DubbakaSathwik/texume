import { randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";

/** Every test also fails if the content policy blocks something the site itself needs. */
export const test = base.extend<{ policy: void }>({
  policy: [
    async ({ context }, provide, info) => {
      const blocked: string[] = [];
      context.on("console", (message) => {
        if (/Content Security Policy/i.test(message.text())) blocked.push(message.text());
      });
      await provide();
      if (!info.title.startsWith("only the site's own scripts")) expect(blocked).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect, type Page };

export const PASSWORD = "a long enough password";

export const isPhone = (page: Page) => page.viewportSize()!.width < 600;

/** Saves a picture when SHOTS names a folder. */
export async function shot(page: Page, name: string, fullPage = false) {
  const folder = process.env.SHOTS;
  if (!folder) return;
  await page.waitForTimeout(1600); // let entrance movement finish
  await page.screenshot({
    path: `${folder}/${isPhone(page) ? "phone" : "web"}-${name}.png`,
    fullPage,
  });
}

export async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra, "the page scrolls sideways").toBeLessThanOrEqual(0);
}

/** Makes one kind of request fail the way the backend does, until `recover`. */
export async function fail(page: Page, path: RegExp, status: number, code: string, message = code) {
  await page.route(path, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fallback()
      : route.fulfill({
          status,
          headers: { "access-control-allow-origin": "http://localhost:3100" },
          json: { error: { code, message, request_id: "test" } },
        }),
  );
}
export const recover = (page: Page) => page.unrouteAll({ behavior: "wait" });

export const HISTORY =
  "Weather Desk, live demo. Shows city forecasts from a public API. Web intern at Campus Lab, " +
  "built the event sign-up pages. Python, React, MongoDB.";

/** A new person each time, so tests do not share data or limits. */
export async function createAccount(page: Page) {
  const email = `${randomUUID().slice(0, 12)}@example.com`;
  await page.goto("/");
  await page.getByRole("button", { name: "Create your account" }).first().click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Create your profile" })).toBeVisible();
  return email;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByRole("button", { name: "Sign in", exact: true }).first().click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password", { exact: true }).fill(password);
  await form.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function fillProfile(page: Page) {
  await page.getByLabel("Profile name").fill("Developer");
  await page.getByLabel("Target role").fill("Full-stack developer, Hyderabad");
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Portfolio link").fill("asha.example.com");
}

export async function signUp(page: Page) {
  const email = await createAccount(page);
  await fillProfile(page);
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByRole("heading", { name: "Pick a template" })).toBeVisible();
  return email;
}

/** Sorts a history and approves every section. */
export async function addDetails(page: Page) {
  await page.goto("/my-details");
  await page.getByLabel("Paste your whole history").fill(HISTORY);
  await page.getByRole("button", { name: "AI add to sections" }).click();
  await expect(page.getByText("Three sections updated.")).toBeVisible({ timeout: 10_000 });
  for (const title of ["Projects", "Experience", "Tech stack"]) {
    const row = page.getByRole("button", { name: `${title} Updated` });
    if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
    await page.getByRole("button", { name: "Use this version" }).click();
    await expect(row).toHaveCount(0);
  }
}

export async function openEditor(page: Page, template = "Classic") {
  await page.goto("/templates");
  await page.getByRole("button", { name: new RegExp(`^${template}`) }).click();
  await compiled(page);
}

/** Our own messages, without the hidden one Next.js adds to every page. */
export const problem = (page: Page) => page.locator("[role=alert]:not(#__next-route-announcer__)");

export const compiled = (page: Page) =>
  expect(page.getByRole("status").filter({ hasText: /^Compiled$/ })).toBeVisible({
    timeout: 20_000,
  });

export const saved = (page: Page) => expect(page.getByText("Saved", { exact: true })).toBeVisible();

export const code = (page: Page) => page.getByRole("textbox", { name: "LaTeX code" });
