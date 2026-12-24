import { AxeBuilder } from "@axe-core/playwright";
import {
  addDetails,
  expect,
  HISTORY,
  isPhone,
  openEditor,
  type Page,
  signUp,
  test,
} from "./helpers";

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
  await page.getByRole("button", { name: "AI help" }).filter({ visible: true }).click();
  await page.getByLabel("Ask AI for help or a change").fill("Add a prize");
  await page.getByRole("button", { name: "Ask AI" }).click();
  await expect(page.getByRole("button", { name: "Apply" })).toBeVisible();
  await check(page, "AI help");
  await page.getByRole("button", { name: /^Close/ }).click();
  if (isPhone(page)) await page.getByRole("button", { name: "preview", exact: true }).click();
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await check(page, "full-screen preview");
  await page.getByRole("button", { name: "Close full screen" }).click();
  await page.getByRole("button", { name: "Margins" }).click();
  await page.getByLabel("top").fill("2"); // shows the problem
  await check(page, "margins");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  if (isPhone(page)) await page.getByRole("button", { name: "code", exact: true }).click();
  await page.getByRole("button", { name: "Split sections" }).click();
  await check(page, "section files");
  await page.getByRole("button", { name: "One file" }).click();
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await page.getByRole("button", { name: "Student or fresher" }).click();
  await page.getByRole("button", { name: "Ask AI what to include" }).click();
  await expect(page.getByRole("button", { name: "Use this" })).toBeVisible();
  await check(page, "AI fill, choosing");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Skip all" })).toBeVisible();
  await check(page, "AI fill, questions");
  await page.getByRole("button", { name: "Skip all" }).click();
  await page.getByRole("link", { name: "Open in editor" }).click();
  if (isPhone(page)) await page.getByRole("button", { name: "preview", exact: true }).click();
  await page.getByRole("button", { name: "Sections", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Projects" })).toBeVisible();
  await check(page, "sections in the editor");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByText("Filled from your details")).toBeVisible();
  await check(page, "history");
  await page.getByRole("link", { name: "Back to editor" }).click();
  if (isPhone(page)) await page.getByRole("button", { name: "preview", exact: true }).click();
  await page.getByRole("link", { name: "ATS score" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Experienced" }).click();
  await page.getByRole("button", { name: "Get my score" }).click();
  await expect(page.getByText("Paste the job description")).toBeVisible();
  await check(page, "ATS score, problems");
  await page.getByRole("button", { name: "Student or fresher" }).click();
  await page.getByRole("button", { name: "Get my score" }).click();
  await expect(page.getByRole("region", { name: "Final review" })).toBeVisible();
  await check(page, "ATS score, results");
});
