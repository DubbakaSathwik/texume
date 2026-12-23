import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";

export { expect, type Page };

/** Each test is a new person with a new address, so tests do not share data or limits. */
export const test = base.extend<{ email: string }>({
  email: async ({}, provide) => provide(`${randomUUID().slice(0, 12)}@example.com`),
  context: async ({ context, email }, provide) => {
    await context.addInitScript((value) => {
      if (!localStorage.getItem("texume-emulator-email"))
        localStorage.setItem("texume-emulator-email", value);
    }, email);
    await provide(context);
  },
});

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

export async function signUp(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Continue with Google" }).first().click();
  await page.getByLabel("Profile name").fill("Developer");
  await page.getByLabel("Target role").fill("Full-stack developer, Hyderabad");
  await page.getByLabel("Portfolio link").fill("asha.example.com");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByRole("heading", { name: "Pick a template" })).toBeVisible();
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
