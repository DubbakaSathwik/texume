import {
  addDetails,
  code,
  compiled,
  createAccount,
  expect,
  fail,
  isPhone,
  noSidewaysScroll,
  openEditor,
  type Page,
  problem,
  recover,
  shot,
  signIn,
  signUp,
  test,
} from "./helpers";

const show = async (page: Page, side: "code" | "preview") => {
  if (isPhone(page)) await page.getByRole("button", { name: side, exact: true }).click();
};
const openScore = async (page: Page) => {
  await show(page, "preview");
  await page.getByRole("link", { name: "ATS score" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "ATS score" })).toBeVisible();
};

test("an ATS score from three AIs, and one review of them", async ({ page }) => {
  await signUp(page);
  await addDetails(page);
  await openEditor(page);
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Skip all" }).click();
  await page.getByRole("link", { name: "Open in editor" }).click();
  await compiled(page);
  await openScore(page);
  await expect(page.getByLabel("Role you want")).toHaveValue("Full-stack developer, Hyderabad");

  await page.getByRole("button", { name: "Experienced" }).click();
  await page.getByRole("button", { name: "Get my score" }).click();
  await expect(page.getByText("Paste the job description")).toBeVisible();
  await page.getByLabel("Job description").fill("We need a web developer who knows Docker well.");
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await page.reload(); // what was typed is still there
  await expect(page.getByLabel("Job description")).toHaveValue(/knows Docker/);
  await page.getByRole("button", { name: "Get my score" }).click();

  const final = page.getByRole("region", { name: "Final review" });
  await expect(final).toContainText("65 out of 100");
  await expect(final).toContainText("Add dates to each project.");
  for (const [name, score] of [
    ["Gemini", 58],
    ["Groq", 64],
    ["NVIDIA", 71],
  ]) {
    const one = page.getByRole("region", { name: `Review by ${name}` });
    await expect(one).toContainText(`${score} out of 100`);
    await expect(one.getByRole("listitem").filter({ hasText: /^Docker$/ })).toBeVisible();
    await expect(one.getByRole("listitem").filter({ hasText: /^Python$/ })).toHaveCount(0);
  }
  await expect(page.getByRole("region", { name: "Measured in your PDF" })).toContainText("1 page");
  await noSidewaysScroll(page);
  await shot(page, "ats-score", true);

  await page.reload(); // the review is kept
  await expect(final).toContainText("65 out of 100");
  await page.getByRole("link", { name: "Back to editor" }).click();
  await compiled(page);
  await show(page, "code");
  await code(page).click();
  await page.keyboard.type("% new");
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await openScore(page);
  await expect(page.getByText("Your resume has changed since this review.")).toBeVisible();
});

test("a failed review keeps what was typed", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await openScore(page);
  await fail(page, /\/review$/, 503, "ai_busy", "AI is busy. Try again in a minute.");
  await page.route(/\/resumes\/[^/]+$/, (route) => route.fallback());
  await page.getByLabel("Role you want").fill("Data analyst");
  await page.getByRole("button", { name: "Get my score" }).click();
  await expect(problem(page)).toContainText("AI");
  await expect(page.getByLabel("Role you want")).toHaveValue("Data analyst");
  await recover(page);
  await page.getByRole("button", { name: "Get my score" }).click();
  await expect(page.getByRole("region", { name: "Final review" })).toBeVisible();
});

test("earlier versions can be seen and brought back", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await code(page).click();
  await page.keyboard.type("% first words");
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await show(page, "preview");
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByText("Edited by you")).toBeVisible();
  await noSidewaysScroll(page);
  await shot(page, "history");
  const start = page.getByRole("listitem").filter({ hasText: "How it was at first" });
  await start.getByRole("button", { name: "View" }).click();
  await expect(page.getByRole("figure", { name: "Earlier version" })).toBeVisible();
  await page.getByRole("button", { name: "Bring back this version" }).click();
  await compiled(page);
  await expect(code(page)).not.toContainText("first words");
  await page.getByRole("button", { name: "Undo last change" }).click();
  await expect(code(page)).toContainText("first words");
  await page.goto("/templates");
  await page.getByRole("link", { name: "History" }).click(); // of every resume
  await expect(page.getByText("Brought back from history")).toBeVisible();
  await expect(page.getByText(/^Classic, /).first()).toBeVisible();
});

test("with auto-save off, work waits for Save now and is not lost", async ({ page, browser }) => {
  const email = await signUp(page);
  await openEditor(page);
  await page.getByRole("switch", { name: "Auto-save" }).click();
  await code(page).click();
  await page.keyboard.type("% mine");
  await expect(page.getByText("Not saved online yet")).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText("Not saved online yet")).toBeVisible();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await shot(page, "autosave-off");
  await page.getByRole("button", { name: "Save now" }).click();
  await expect(page.getByText(/^Saved at/)).toBeVisible();

  const other = await (await browser.newContext()).newPage(); // another device
  await other.goto("/");
  await signIn(other, email);
  await expect(other.getByRole("heading", { name: "Pick a template" })).toBeVisible();
  await other.goto(page.url());
  await compiled(other);
  await expect(code(other)).toContainText("% mine");

  await code(page).click();
  await page.keyboard.type(" again");
  await expect(page.getByText("Not saved online yet")).toBeVisible();
  await page.reload();
  await compiled(page);
  await expect(code(page)).toContainText("again");
  await page.getByRole("switch", { name: "Auto-save" }).click();
  await expect(page.getByRole("switch", { name: "Auto-save" })).toBeChecked();
});

test("unfinished work follows the person to another device", async ({ page, browser }) => {
  const email = await createAccount(page);
  await page.getByLabel("Full name").fill("Half Typed");
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  const other = await (await browser.newContext()).newPage();
  await other.goto("/");
  await signIn(other, email);
  await expect(other.getByLabel("Full name")).toHaveValue("Half Typed");
  await other.getByLabel("Profile name").fill("Me");
  await other.getByRole("button", { name: "Create profile" }).click();
  await expect(other.getByRole("heading", { name: "Pick a template" })).toBeVisible();

  await other.goto("/my-details");
  await other.getByLabel("Paste your whole history").fill("My long story");
  await other.waitForTimeout(1800);
  await page.goto("/my-details");
  await expect(page.getByLabel("Paste your whole history")).toHaveValue("My long story");
});

test("answers in AI fill are kept, also after losing the connection", async ({ page, context }) => {
  await signUp(page);
  await addDetails(page);
  await openEditor(page);
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await context.setOffline(true);
  await page.getByLabel("Any certificates to add?").fill("Python basics");
  await expect(page.getByText("Not saved online. Kept in this browser")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/^Saved at/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Any certificates to add?")).toHaveValue("Python basics");
});
