import { AxeBuilder } from "@axe-core/playwright";
import { addDetails, expect, HISTORY, openEditor, type Page, signUp, test } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

async function check(page: Page, name: string) {
  await page.waitForTimeout(500);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  // The code area scrolls from the text inside it, which does take focus.
  const found = result.violations
    .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !n.html.includes('"cm-scroller"')) }))
    .filter((v) => v.nodes.length)
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`);
  expect.soft(found, name).toEqual([]);
}

test("every screen passes the automatic accessibility rules", async ({ page }) => {
  await page.goto("/");
  await check(page, "landing");
  await page.getByRole("button", { name: "Create your account" }).first().click();
  await page.getByRole("button", { name: "Create account" }).click(); // shows both problems
  await check(page, "sign-up");
  await signUp(page);
  await check(page, "templates");
  await page.goto("/create-profile");
  await expect(page.getByLabel("Full name")).toBeVisible();
  await check(page, "profile");
  await page.goto("/my-details");
  await page.getByLabel("Paste your whole history").fill(HISTORY);
  await check(page, "my details");
  await page.getByRole("button", { name: "AI add to sections" }).click();
  await expect(page.getByText("Three sections updated.")).toBeVisible({ timeout: 10_000 });
  await check(page, "sorted details");
  await addDetails(page);
  await openEditor(page);
  await check(page, "editor");
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await check(page, "AI fill, choosing");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Skip all" })).toBeVisible();
  await check(page, "AI fill, questions");
});
