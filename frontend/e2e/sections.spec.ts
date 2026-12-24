import {
  addDetails,
  code,
  compiled,
  expect,
  isPhone,
  noSidewaysScroll,
  openEditor,
  type Page,
  shot,
  signUp,
  test,
} from "./helpers";

const titles = (page: Page) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox") })
    .evaluateAll((rows) =>
      rows.map((row) => row.querySelector("label span")!.firstChild!.textContent),
    );

const toCode = async (page: Page) => {
  if (isPhone(page)) await page.getByRole("button", { name: "code", exact: true }).click();
};
const toPreview = async (page: Page) => {
  if (isPhone(page)) await page.getByRole("button", { name: "preview", exact: true }).click();
};

test("choosing and ordering sections, with help from AI", async ({ page }) => {
  await signUp(page);
  await addDetails(page);
  await openEditor(page);
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await expect(page.getByRole("checkbox", { name: "Objective" })).not.toBeChecked();
  await page.getByRole("button", { name: "Student or fresher" }).click();
  await expect(page.getByRole("checkbox", { name: "Objective" })).toBeChecked();
  expect((await titles(page)).slice(0, 4)).toEqual([
    "Objective",
    "Education",
    "Tech stack",
    "Projects",
  ]);

  // The buttons keep the keyboard focus on the row that moves
  const up = page.getByRole("button", { name: "Move Projects up" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(up).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await titles(page)).slice(0, 4)).toEqual([
    "Objective",
    "Projects",
    "Education",
    "Tech stack",
  ]);

  // Dragging
  const handle = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { name: "Education" }) })
    .locator("[title='Drag to move']");
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + 8, from.y + 20);
  await page.mouse.down();
  for (let y = 0; y <= 70; y += 5) await page.mouse.move(from.x + 8, from.y + 20 + y);
  await page.mouse.up();
  expect((await titles(page)).slice(0, 4)).toEqual([
    "Objective",
    "Projects",
    "Tech stack",
    "Education",
  ]);
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Objective" })).toBeChecked();
  expect((await titles(page))[2]).toBe("Tech stack");

  await page.getByRole("button", { name: "Ask AI what to include" }).click();
  await expect(page.getByText("Weather Desk is your strongest work.")).toBeVisible();
  await shot(page, "sections-advice", true);
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Use this" }).click();
  expect((await titles(page)).slice(0, 2)).toEqual(["Objective", "Education"]);
  await expect(page.getByRole("checkbox", { name: "Experience" })).not.toBeChecked();
  await shot(page, "sections-list", true);

  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Write my objective with AI" }).click();
  const text = page.getByLabel("What is your objective?");
  await expect(text).toHaveValue(/^Seeks a web role/);
  await expect(page.getByText("Not found in your text: MIT")).toBeVisible();
  await shot(page, "sections-objective", true);
  await text.fill("Seeks a web role, using Python and React.");
  await expect(page.getByText("Not found in your text: MIT")).toHaveCount(0);
  await page.getByRole("button", { name: "Add and fill" }).click();
  await expect(page.getByRole("heading", { name: "Your resume is filled." })).toBeVisible();
  await expect(page.getByRole("complementary")).toContainText("Seeks a web role, using Python");
  await page.getByRole("link", { name: "Open in editor" }).click();
  await compiled(page);
  await toPreview(page);
  const paper = (await page.getByRole("figure", { name: "Resume preview" }).textContent())!;
  expect(paper.indexOf("Objective")).toBeLessThan(paper.indexOf("Projects"));
  expect(paper).not.toContain("Experience");
});

async function filledEditor(page: Page) {
  await signUp(page);
  await addDetails(page);
  await openEditor(page);
  await page.getByRole("link", { name: "AI fill" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Skip all" }).click();
  await page.getByRole("link", { name: "Open in editor" }).click();
  await compiled(page);
}

test("each section can have its own file, and the paper stays one", async ({ page }) => {
  await filledEditor(page);
  const preview = page.getByRole("figure", { name: "Resume preview" });
  await page.getByRole("button", { name: "Split sections" }).click();
  await expect(code(page)).toContainText("\\input{projects.tex}");
  await expect(code(page)).not.toContainText("Weather Desk");
  await page.getByRole("button", { name: "projects.tex" }).click();
  const part = page.getByRole("textbox", { name: "LaTeX code of projects.tex" });
  await expect(part).toContainText("Weather Desk");
  await part.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("\\point{Typed in its own file}");
  await page.keyboard.press("ControlOrMeta+Enter");
  await compiled(page);
  await toPreview(page);
  await expect(preview).toContainText("Typed in its own file");
  await expect(preview).toContainText("Campus Lab");
  await toCode(page);
  await shot(page, "editor-files");
  await noSidewaysScroll(page);

  await part.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("\\badcommand");
  await page.getByRole("button", { name: "main.tex" }).click();
  await page.getByRole("button", { name: "Run", exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: /^projects\.tex, line \d$/ }).click();
  await expect(part).toBeFocused();
  await page.getByRole("button", { name: "Fix with AI" }).click();
  await expect(page.getByText("Error fixed. Your words are unchanged.")).toBeVisible();
  await expect(part).not.toContainText("badcommand");

  await page.reload(); // the choice is remembered, and nothing is lost
  await compiled(page);
  await expect(page.getByRole("button", { name: "experience.tex" })).toBeVisible();
  await page.getByRole("button", { name: "One file" }).click();
  await expect(code(page)).toContainText("Typed in its own file");
  await expect(code(page)).not.toContainText("\\input{projects.tex}");
});

test("sections move and margins change without touching the text", async ({ page }) => {
  await filledEditor(page);
  await toPreview(page);
  const preview = page.getByRole("figure", { name: "Resume preview" });
  await page.getByRole("button", { name: "Sections", exact: true }).click();
  await shot(page, "editor-sections");
  await page.getByRole("button", { name: "Move Projects down" }).click();
  await page.getByRole("checkbox", { name: "Tech stack" }).uncheck();
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Sections changed.")).toBeVisible();
  await expect(preview).not.toContainText("Tech stack");
  const paper = (await preview.textContent())!;
  expect(paper.indexOf("Experience")).toBeLessThan(paper.indexOf("Weather Desk"));

  await page.getByRole("button", { name: "Margins" }).click();
  const top = page.getByLabel("top");
  await expect(top).toHaveValue("18");
  await expect(page.locator(".margin-guide").first()).toBeVisible();
  await top.fill("2");
  await expect(page.getByText("Use 5 to 60 mm for each side.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply margins" })).toBeDisabled();
  await page.getByRole("button", { name: "Wide" }).click();
  await page.getByLabel("left").fill("30");
  await shot(page, "editor-margins");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Apply margins" }).click();
  await expect(page.getByText("Margins changed.")).toBeVisible();
  await page.getByRole("button", { name: "Margins" }).click();
  await expect(page.getByLabel("left")).toHaveValue("30");
  await page.getByRole("button", { name: "Undo last change" }).click();
  await compiled(page);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Margins" }).click();
  await expect(page.getByLabel("left")).toHaveValue("18");
  await toCode(page);
  await expect(code(page)).toBeVisible();
});
