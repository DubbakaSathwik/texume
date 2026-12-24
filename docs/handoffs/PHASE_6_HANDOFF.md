# Phase 6 handoff: Sections

## A. Phase
Phase 6, on branch `phase-6-sections`, started from `main` at `15bfa3c`. Date: 24 Dec 2026 (UTC).

The owner asked for a checklist of sections that can be put in order, with an AI button. During the phase they added: one file per section in the editor, and editable page margins.

## B. Completed
- **New sections:** Objective, Achievements, Activities and Languages. There are now eleven.
- **Checklist on AI fill:** tick sections, and move them by dragging, with arrow buttons or from the keyboard. "Student or fresher" and "Experienced" set the usual choice. Remembered for each resume.
- **AI advice:** "Ask AI what to include" suggests sections and order with reasons. Nothing changes until "Use this".
- **Objective:** typed, or written by AI from the other sections. Names and numbers not found there are flagged.
- **Sections in the editor:** move or remove sections of the finished resume. Text edited in the code stays.
- **Split sections:** one button shows `main.tex`, `projects.tex`, `experience.tex` and so on. It is one paper; errors name the file and line. "One file" joins them again.
- **Margins:** top, bottom, left and right in millimetres, or Narrow, Normal, Wide. Dashed lines show them on the page before they are applied.
- "Undo last AI change" is now "Undo last change", and also covers sections and margins.
- **Heading line:** the gap is smaller in new imports, and AI refining may no longer change heading lines.
- **Banner template:** its name and band now follow the margins. Older Banner resumes are corrected when their margins are changed.

## C and D. Verified, with results
See the Phase 6 table in `docs/TEST_REPORT.md`.

## E. Security review
- The three new addresses need sign-in. A resume's plan and advice work only for its owner. Both AI steps count one daily action and share the per-minute limit.
- The person's text is marked as data in the prompts, and the answers are checked against a fixed shape.
- Section names are checked in the API and again by MongoDB.
- Files are cut and joined in the browser. The backend receives one document, compiled in the same locked-down compiler.
- No new packages, keys or outside services.

## F. Open issues
1. Resumes and templates saved before this phase keep their old heading gap. Import the template again, or ask AI help to move the line.
2. "Add a section" fills the resume again from My details, so changes made only in the code are replaced. The screen says so, and it can be undone once.
3. Undo goes back one step.
4. Splitting works at `\section` lines. A document without them stays one file.
5. The AI's advice is an opinion and can differ between tries.
6. Groq allows 100 requests a day for everyone together; NVIDIA answers after that, more slowly.
7. Not tested: Safari, Firefox, real phones, screen readers.
8. Still open from before: "Delete my data", email service, change password, Gemini billing.

## G. Structure
- `backend/app/services/advising.py`: advice and objective
- `backend/app/models/content.py`: the sections
- `frontend/src/lib/tex-files.ts`: split, join, move, margins
- `frontend/src/lib/section-plan.ts`: usual sections and starting choice
- `frontend/src/components/`: `section-list`, `sections-dialog`, `source-editor`, `margins-panel`

## H. Environment
Nothing new.

## I. Test accounts
None kept by the tests.

## J. Backend summary
MongoDB. Migration `m0002_more_sections` runs by itself when the new version starts, and needs the Atlas role `dbAdmin` that `m0001` already needed. It changes rules, not data. **After people use the new sections, do not go back to an older version of the app; it cannot read them.** New addresses are in `docs/ARCHITECTURE.md`.

## K. File storage
None.

## L. Checklist
- [x] Choose and order sections; the resume prints in that order
- [x] AI advice and objective change nothing without approval
- [x] Split files join to exactly the same document
- [x] Margins work on all three templates and on sidebar designs
- [x] Works at 1280 px and 390 px, and from the keyboard
- [ ] Merged and deployed by the owner

## M. Next phase
Phase 7, then Phase 8.

## N. Instructions for Phase 7: ATS review
Wait for the owner's "Start Phase 7". Branch from the latest `main`, or from `phase-6-sections` if it is not merged.

The owner's words: "i need the ATS score ( from all the AI providers... show me the 3 different review and 1 review whcih will review all the 3 reviews ) giving me the score, what are strengths , layout, missing, etc etc... before the analyse start i should about to add the job description and my role ( student and fresher role dont need decription )".

1. **Before it starts:** ask for the role (start with the profile's role), Student or fresher / Experienced (start with `plan.level`), and the job description, which is optional for students and freshers.
2. **Three reviews:** Gemini, Groq and NVIDIA each get the same resume text, role and job description, separately and at the same time. This feature must not use the backup rule, or one service would answer twice. `Services.complete` has that rule, so call the services directly.
3. **Shape of a review:** score 0 to 100, strengths, layout, missing words and sections, and what to fix first. Check it with Pydantic. Give facts we can measure ourselves (pages, missing contact details, words of the job description that do not appear, two columns) to all three, so they judge the same thing.
4. **Final review:** one more call reads the reviews, says where they agree and differ, and gives one score. If a service fails, show the others and say which is missing. With one review, skip the final one.
5. **Limits:** Groq allows 8,000 tokens a minute, so keep its review and the final review small. Decide how many daily actions a review costs, and show it.
6. **Honesty:** say on the screen that these are AI estimates and not the score of a real ATS.
7. **Privacy:** resume text will also reach Gemini, whose free plan may use it and is not meant for personal details. Change the texts on the landing page and My details, and `SECURITY.md`. Ask the owner about Gemini billing again.
8. Stop with `PHASE_7_HANDOFF.md`.

### Phase 8 in short: history and automatic saving
The owner asked for a history for each person, kept 30 days in MongoDB, so that work is easy to resume; automatic saving of everything, with an auto-save button; and no lost work without internet.

- Already there: text saves as it is typed, unsaved text is kept in the browser, and it is sent when the connection returns.
- To build: a `versions` collection (owner, resume, text, time) that MongoDB empties after 30 days with a TTL index; one version for each stretch of work, not each key press, because Atlas Free holds about 512 MB; a History screen to view and bring back a version; "Continue where you left off"; an auto-save switch with the last saved time and "Save now"; the same for AI fill answers and the profile, which are not kept today.
- Ask the owner whether 30 days applies only to old versions or also to the resumes themselves. Do not delete resumes without a clear yes.
