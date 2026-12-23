import { readFileSync } from "node:fs";
import {
  addDetails,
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

test("from sign-in to a downloaded PDF", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(String(e)));

  await page.goto("/");
  await shot(page, "landing", true);
  await page.getByRole("button", { name: "Continue with Google" }).first().click();
  await page.getByLabel("Profile name").fill("Developer");
  await page.getByLabel("Target role").fill("Full-stack developer, Hyderabad");
  await page.getByLabel("Portfolio link").fill("asha.example.com");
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
  await page
    .getByRole("button", { name: "Compile", exact: true })
    .filter({ visible: true })
    .click();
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
