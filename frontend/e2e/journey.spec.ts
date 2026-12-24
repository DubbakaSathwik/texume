import { readFileSync } from "node:fs";
import {
  addDetails,
  createAccount,
  fillProfile,
  HISTORY,
  isPhone,
  noSidewaysScroll,
  problem,
  openEditor,
  shot,
  signUp,
  compiled,
  expect,
  saved,
  test,
} from "./helpers";

test("from a new account to a downloaded PDF", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));

  await page.goto("/");
  await shot(page, "landing", true);
  await createAccount(page);
  await fillProfile(page);
  await shot(page, "profile");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByRole("heading", { name: "Start with your history" })).toBeVisible();
  await shot(page, "templates-first");

  await page.getByRole("link", { name: "Add my details" }).click();
  await page.getByLabel("Paste your whole history").fill(HISTORY);
  await shot(page, "details-paste");
  await page.getByRole("button", { name: "AI add to sections" }).click();
  await expect(page.getByText("Sorting into sections")).toBeVisible();
  await expect(page.getByText("Three sections updated.")).toBeVisible();
  await shot(page, "details-sorted");
  await noSidewaysScroll(page);
  await addDetails(page);
  await page.getByRole("button", { name: "Education Empty" }).click();
  await page
    .getByLabel("Education", { exact: true })
    .fill("### B.E. Computer Science | Campus | 2028");
  await saved(page);

  await openEditor(page);
  await shot(page, "editor-empty");
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await expect(page.getByRole("checkbox", { name: /Projects/ })).toBeChecked();
  await shot(page, "fill-choose");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "A few details are missing" })).toBeVisible();
  await page.getByLabel("Any certificates to add?").fill("Python basics, Campus Lab");
  await shot(page, "fill-questions");
  await page.getByRole("button", { name: "Add and fill" }).click();
  await expect(page.getByRole("heading", { name: "Your resume is filled." })).toBeVisible();
  await expect(page.getByRole("complementary")).toContainText("Python basics, Campus Lab");
  await shot(page, "fill-done");
  await page.getByRole("link", { name: "Open in editor" }).click();
  await compiled(page);
  await shot(page, "editor-filled");
  if (isPhone(page)) {
    await page.getByRole("button", { name: "preview" }).click();
    await shot(page, "editor-preview");
  }
  await expect(page.getByRole("figure", { name: "Resume preview" })).toContainText("Weather Desk");
  for (const typed of ["Asha Rao", "asha.example.com", "Python basics, Campus Lab", "2028"])
    await expect(page.getByRole("figure", { name: "Resume preview" })).toContainText(typed);
  await noSidewaysScroll(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).filter({ visible: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Asha-Rao-resume.pdf");
  expect(
    readFileSync(await file.path())
      .subarray(0, 5)
      .toString(),
  ).toBe("%PDF-");

  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();
  await shot(page, "templates");
  await noSidewaysScroll(page);
  expect(problems).toEqual([]);
});

test("a one-question fill, and skipping it", async ({ page }) => {
  await signUp(page);
  await addDetails(page);
  await page.getByRole("button", { name: "Projects" }).click();
  await page.getByLabel("Projects", { exact: true }).fill("### Weather Desk | Live demo | 2026");
  await saved(page);
  await page.getByRole("button", { name: "Experience" }).click();
  await page.getByLabel("Experience", { exact: true }).fill("### Web intern | Campus Lab | 2026");
  await saved(page);
  await page.getByRole("button", { name: "Education Empty" }).click();
  await page.getByLabel("Education", { exact: true }).fill("### B.E. | Campus | 2028");
  await saved(page);
  await openEditor(page, "Banner");
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Any certificates to add?" })).toBeVisible();
  await shot(page, "fill-one-question");
  await page.getByRole("button", { name: "Skip section" }).click();
  await expect(page.getByRole("heading", { name: "Your resume is filled." })).toBeVisible();
  await expect(page.getByRole("complementary")).not.toContainText("Certificates");
});

test("an updated section waits for approval, and old versions come back", async ({ page }) => {
  await signUp(page);
  await addDetails(page);
  await page.getByRole("button", { name: "Projects" }).click();
  await page.getByLabel("Projects", { exact: true }).fill("### Old project | Mine | 2025");
  await saved(page);
  await page
    .getByRole("button", { name: "Add more" })
    .or(page.getByLabel("Paste your whole history"))
    .click();
  await page.getByLabel("Paste your whole history").fill(`${HISTORY} (no year)`);
  await page.getByRole("button", { name: "AI add to sections" }).click();
  await expect(page.getByLabel("Projects, updated version")).toHaveValue(/Weather Desk/);
  await expect(page.getByText("Not found in your text: 2026")).toBeVisible();
  await shot(page, "details-flags");
  await page.getByRole("button", { name: "Old", exact: true }).click();
  await expect(page.getByLabel("Projects", { exact: true })).toHaveValue(/Old project/);
  await page.getByRole("button", { name: "Updated", exact: true }).click();
  await page.getByRole("button", { name: "Use this version" }).click();
  await expect(page.getByLabel("Projects", { exact: true })).toHaveValue(/Weather Desk/);
  await page.getByText(/Earlier versions/).click();
  await page
    .getByRole("button", { name: /Use the version saved/ })
    .first()
    .click();
  await expect(page.getByLabel("Projects", { exact: true })).toHaveValue(/Old project/);
  await page.getByRole("button", { name: "projects.md" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .md" }).click();
  expect((await download).suggestedFilename()).toBe("projects.md");
});

test("a broken document shows its line, and AI fixes it", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  const code = page.getByRole("textbox", { name: "LaTeX code" });
  await code.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ArrowUp"); // to the \end{document} line; LaTeX ignores what follows
  await page.keyboard.press("Home");
  await page.keyboard.type("\\badcommand");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Run", exact: true }).filter({ visible: true }).click();
  await expect(problem(page)).toHaveText("One error stops the PDF");
  await expect(page.getByText("Has an error")).toBeVisible();
  await shot(page, "editor-error");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: /^Line \d+$/ }).click();
  await expect(code).toBeFocused();
  await page.getByRole("button", { name: "Show last working PDF" }).click();
  await expect(page.getByText("This is your last working version.")).toBeVisible();
  if (isPhone(page)) await page.getByRole("button", { name: "code", exact: true }).click();
  await page.getByRole("button", { name: "Fix with AI" }).click();
  await expect(page.getByText("Error fixed. Your words are unchanged.")).toBeVisible();
  await expect(code).not.toContainText("badcommand");
  await expect(page.getByText("This is your last working version.")).toHaveCount(0);
});

test("AI help answers, and changes the resume only when told to", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await compiled(page);
  const code = page.getByRole("textbox", { name: "LaTeX code" });
  await page.getByRole("button", { name: "AI help" }).filter({ visible: true }).click();
  const box = page.getByLabel("Ask AI for help or a change");
  if (!isPhone(page)) await expect(box).toBeFocused();
  await page.getByRole("button", { name: "What can I improve?" }).click();
  await expect(page.getByText("your resume is clear")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);

  await box.fill("Add a prize");
  await box.press("Enter");
  await expect(page.getByText("Not found in your text: HackTown, 2025")).toBeVisible();
  await shot(page, "editor-ask");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Applied", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Close/ }).click();
  const preview = page.getByRole("figure", { name: "Resume preview" });
  await expect(preview).toContainText("HackTown");
  await page.getByRole("button", { name: "Undo last AI change" }).click();
  await expect(preview).not.toContainText("HackTown");
  if (isPhone(page)) await page.getByRole("button", { name: "code", exact: true }).click();
  await expect(code).not.toContainText("HackTown");
});

test("AI help explains an error, and an old suggestion is not applied", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await compiled(page);
  const code = page.getByRole("textbox", { name: "LaTeX code" });
  await code.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Home");
  await page.keyboard.type("\\badcommand");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByText("A command here is misspelt or does not exist.")).toBeVisible();
  await page.getByRole("button", { name: "Explain it" }).click();
  await expect(page.getByText("That command does not exist, so I removed it.")).toBeVisible();
  await page.getByRole("button", { name: /^Close/ }).click();
  await code.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("% mine");
  await page.getByRole("button", { name: "AI help" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("The code changed after this suggestion.")).toBeVisible();
  await expect(code).toContainText("% mine");
});

test("the print layout fills the screen, zooms and prints only the pages", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await compiled(page);
  if (isPhone(page)) await page.getByRole("button", { name: "preview", exact: true }).click();
  await page.getByRole("button", { name: "Full screen" }).click();
  const full = page.getByRole("dialog", { name: "Full-screen preview" });
  await expect(full.getByText("Page 1 of 1")).toBeVisible();
  await shot(page, "editor-full");
  await noSidewaysScroll(page);
  const sheet = full.locator("canvas");
  const before = (await sheet.boundingBox())!.width;
  await full.getByRole("button", { name: "Zoom in" }).click();
  await expect(full.getByText("125%")).toBeVisible();
  expect((await sheet.boundingBox())!.width).toBeCloseTo(before * 1.25, 0);

  await page.evaluate(() => {
    window.print = () => document.documentElement.setAttribute("data-printed", "yes");
  });
  await full.getByRole("button", { name: "Print" }).click();
  await expect(page.locator("html[data-printed]")).toHaveCount(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#print-pages canvas")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview" })).toBeHidden();
  await expect(full).toBeHidden();
  const paper = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(paper.match(/\/Type \/Page\b/g)).toHaveLength(1);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator("#print-pages")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(full).toHaveCount(0);
});

test("adding, comparing and removing a template", async ({ page }) => {
  await signUp(page);
  const file = {
    name: "my look.png",
    mimeType: "image/png",
    buffer: readFileSync("../design/reference/web/03-templates/template-ready.png"),
  };
  const picker = page.locator("input[type=file]").first();
  await picker.setInputFiles({ ...file, name: "cv.docx" });
  await expect(problem(page)).toContainText("Use a PNG, JPG or PDF file.");
  await picker.setInputFiles(file);
  await expect(page.getByText("Reading the layout")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Does it match?" })).toBeVisible();
  await shot(page, "import-compare");
  await expect(page.getByRole("figure", { name: "The rebuilt template" })).toContainText(/\w/);
  await page.getByRole("button", { name: "Use it now" }).click();
  await compiled(page);
  await page.goto("/templates");
  await page.getByRole("button", { name: "Remove my look" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: /^my look/ })).toHaveCount(0);
});

test("managing resumes and the account", async ({ page }) => {
  await signUp(page);
  await openEditor(page);
  await page.goto("/templates");
  await page.getByRole("button", { name: "Manage" }).click();
  await shot(page, "resumes");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Account/ }).click();
  await shot(page, "account");
  await page.getByRole("link", { name: "Edit profile" }).click();
  await page.getByLabel("Full name").fill("Asha R Rao");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: /Paste your story/ })).toBeVisible();
  await page.goto("/templates");
  await expect(page).toHaveURL(/\/$/);
});
