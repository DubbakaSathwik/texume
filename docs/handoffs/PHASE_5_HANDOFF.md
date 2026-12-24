# Phase 5 handoff: Editor

## A. Phase
Phase 5, on branch `phase-5-editor`, started from `main` at `3d47268`. Date: 24 Dec 2026 (UTC).
The owner asked for seven features. They are built in three phases:

| Phase | Requests |
|---|---|
| **5. Editor (this one)** | 1 run and see errors, 2 AI help button, 3 print layout, 4 ask AI for changes, 7 full screen |
| 6. Sections | 6 checklist, order, new sections such as Objective, AI button |
| 7. ATS review | 5 score from three AIs and one review of the three |

## B. Completed
- **Run:** the old Compile button. The code tab always says whether there are errors. Common errors are explained in plain words, with the original message below, and "Explain it" asks AI.
- **AI help:** always in the editor. Beside the preview from 1200 px, over the page below that.
- **Ask AI for changes:** AI answers, or offers exact changes. The person sees old and new text, the page count and any invented names or numbers, and then chooses Apply or No thanks. "Undo last AI change" brings the old text back.
- **Full screen:** whole A4 pages with page numbers, whole page or fit width, zoom from 50% to 200%.
- **Print:** opens the browser's print window with only the resume's pages.

## C and D. Verified, with results
See the Phase 5 table in `docs/TEST_REPORT.md`.

## E. Security review
- `/resumes/{id}/ask` needs sign-in, works only on the person's own resume, counts one daily AI action and shares the per-minute AI limit. It saves nothing.
- The document, the errors and the earlier conversation are marked as data in the prompt. A change must match one exact place, and the result must compile in the same locked-down compiler.
- GitHub's code scan found a pattern in the fact check that crafted text could make very slow. Fixed, with a test.
- The conversation is kept only in the open page, not in the database or logs.
- The resume text goes to Groq or NVIDIA, as repair already did. No new service receives it.
- No new packages, keys or database fields.

## F. Open issues
1. Printing sends 300 dpi pictures of the pages. For selectable text, download the PDF. Real printers, Safari, Firefox and real phones are untested.
2. Invented facts are found by comparing names and numbers. An invented claim in ordinary words is not found, so the person must read each change.
3. Groq allows 100 requests a day for everyone together. After that NVIDIA answers, in about 30 seconds or more.
4. In some imported templates the line under a heading sits too far below it. Planned for Phase 6.
5. Still open from before: "Delete my data", email service, change password, Gemini billing.

## G. Structure
- `backend/app/services/asking.py`: prompt, reading and applying changes, fact check
- `frontend/src/components/ask-ai.tsx`, `full-preview.tsx`, `pdf-view.tsx` (`printPdf`)
- `frontend/src/lib/latex-hints.ts`: plain words for LaTeX errors
- `frontend/src/screens/editor.tsx`: joins them

## H. Environment
Nothing new.

## I. Test accounts
None kept. Tests make their own.

## J. Backend summary
MongoDB, unchanged: no migration. `POST /resumes/{id}/ask` is new. `PUT /resumes/{id}` accepts `from_ai`, which keeps the text from before for undo.

## K. File storage
None.

## L. Checklist
- [x] Edit, run and see errors with line numbers
- [x] AI help is visible at both sizes
- [x] A proposed change is not saved until Apply, and can be undone
- [x] A change that does not compile is never offered
- [x] Full screen and print layout
- [ ] Merged and deployed by the owner
- [ ] Printed on a real printer

## M. Next phase
Phase 6: sections.

## N. Instructions for Phase 6
Wait for the owner's "Start Phase 6". Branch from the latest `main`, or from `phase-5-editor` if it is not merged.
1. **New sections.** Add Objective, Achievements and others that are useful to students to `Kind` in `models/content.py`. The names are also in the MongoDB validators, so add migration `m0002`; never change `m0001`, which has run on the live database. Update titles, the sort and fill prompts, `design.py`, the website and the tests.
2. **Checklist.** On the AI fill screen: tick sections, and move them up and down by dragging, buttons and keyboard. Show which are empty, and which are usual for a student or for an experienced person. Save the choice and order with the resume, and use it in `render.render`.
3. **AI button.** Suggests which sections to add, drop or move, with a reason. It proposes; the person decides. Use `one_action` and Groq with NVIDIA as backup.
4. **Heading line.** Fix the gap in `_headings` in `design.py`, and check it against the owner's template.
5. Stop with `PHASE_6_HANDOFF.md` and instructions for Phase 7.

Phase 7 in short: ask for the role and job description (not needed for students and freshers), get three separate reviews from Gemini, Groq and NVIDIA, then one that reviews them. Resume text will then reach Gemini too, so the privacy text must change. Say clearly that it is an AI estimate and not a real ATS result.
