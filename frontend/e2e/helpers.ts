import { expect, type Page } from "@playwright/test";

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

export async function fail(
  page: Page,
  method: string,
  status: number,
  code: string,
  message = code,
) {
  await page.evaluate(
    (value) => localStorage.setItem("texume-demo-fail", value),
    JSON.stringify({ [method]: { status, code, message } }),
  );
}
export const recover = (page: Page) =>
  page.evaluate(() => localStorage.removeItem("texume-demo-fail"));

export const HISTORY =
  "Built Weather Desk, a live city forecast app. Web intern at Campus Lab. Python, React, MongoDB.";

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
  await expect(page.getByText("Three sections updated.")).toBeVisible();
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
  await expect(page.getByRole("status").filter({ hasText: /^Compiled$/ })).toBeVisible();
}

/** Our own messages, without the hidden one Next.js adds to every page. */
export const problem = (page: Page) => page.locator("[role=alert]:not(#__next-route-announcer__)");
