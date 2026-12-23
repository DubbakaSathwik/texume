# Phase 1 handoff: Backend

## A. Phase
Phase 1, the backend, on branch `phase-1-backend`. Date: 23 Dec 2026 (UTC).

**Status: built and tested, except with real AI.** No NVIDIA key was available, so AI replies in tests were written by hand.

## B. Completed
- **Compiler service:** LaTeX to PDF, or errors with line numbers
- **Templates:** Classic, Centered, Banner
- **Database:** 7 collections with strict rules, indexes and a repeatable migration
- **Sign-in checks and access rules**
- **Profile and sections:** sort, approve, discard, restore, edit, `.md` file
- **AI fill:** questions about missing sections and dates, answers, skip
- **Resumes:** edit, compile, undo, last working version, AI repair
- **Template import** from PNG, JPG or PDF
- **Limits,** clear errors, and Docker images for both services

## C and D. Verified, with results
191 backend and 31 compiler tests pass. Details, timings and commands are in `docs/TEST_REPORT.md`.

## E. Security review
See `docs/SECURITY.md`. One serious hole was found and closed: LaTeX could have read the compiler's secret.

## F. Open issues
1. **AI quality is unknown** for sorting, filling, repair and import.
2. The chosen NVIDIA model may need different settings. Names are configuration.
3. Real Google sign-in, Atlas and Render are untested.
4. The fact check can miss an invented lowercase word in a bullet point.
5. Letters outside the Latin alphabet cannot be printed. The user is told which ones.
6. A date given as an answer is used in that resume only, so the next fill asks again.
7. Imported templates are always one column, even if the picture has two.
8. The compiler image is 1.1 GB, so its first build on Render will be slow.
9. Footer name is still undecided.

## G. Structure and changes from the Phase 0 design
`compiler/app/latex.py` runs LaTeX. In `backend/app/`: `api/` addresses, `services/` logic, `repositories/` database, `latex_templates/` templates.

- LaTeX runs as a separate user, and the service starts as root to allow it.
- The compiler image uses Ubuntu 24.04, the same LaTeX version the tests ran on.
- Text already in the standard section shape is filled without AI. This is faster, uses no daily action and cannot invent anything.
- Added: `restore`, `undo` and template `preview`.
- `templates/` moved into the backend.

## H. Environment
`backend/.env.example` lists every variable. Secrets: `MONGODB_URI`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `COMPILER_SHARED_SECRET`, `NVIDIA_API_KEY`. The compiler needs only `COMPILER_SHARED_SECRET`.

## I. Test accounts
None. Tests create throwaway users in the emulator.

## J. Backend summary
No Supabase in this stack. MongoDB details are in `docs/DATABASE.md`. Access rules live in the repository layer in place of RLS.

## K. File storage summary
No R2 and no file storage. PDFs are made when asked for. Uploaded pictures are never saved.

## L. Checklist
- [x] Compiler: good, broken and harmful files tested
- [x] Three templates compile with short, long, missing and special-character content
- [x] Migration runs twice safely
- [x] Bad tokens refused; one user cannot reach another's data
- [x] Both images run within Render's free limits (imitated)
- [ ] Five real histories sorted by real AI with nothing invented
- [ ] Three of five pictures rebuilt by real AI
- [ ] Owner has merged this branch and said to start Phase 2

## M. What remains
The real-AI checks above, then Phases 2, 3 and 4.

## N. Instructions for Phase 2

### For the owner
1. **Add the NVIDIA key.** Get one from [build.nvidia.com](https://build.nvidia.com). In the session's title bar, open the cloud environment menu, choose **Edit** for the `texume` environment, and add it under **Network secrets**: host `integrate.api.nvidia.com`, header `Authorization`, prefix `Bearer`. Then say it is saved. Never put it in chat or in this public repository.
2. **Merge `phase-1-backend` into `main`** when you are happy with it.
3. **Create the Firebase project** and turn on Google sign-in. It is needed by Phase 3.
4. **Decide the footer name.**
5. Say "Start Phase 2".

Phase 2 can start without steps 1 and 3.

### For the next Claude session
1. Read `CLAUDE.md`, `docs/PROJECT_STATE.md`, this file and `docs/ARCHITECTURE.md`.
2. If the key is saved, run the real-AI tests first and fix prompts or change models before Phase 2. Update `TEST_REPORT.md` with true results.
3. Work on branch `phase-2-frontend`, from the latest `main` once Phase 1 is merged.
4. Build in `frontend/`: Next.js static export, TypeScript strict, Tailwind. Take colours, type and spacing from `design/css/tokens.css` and `design/design-system/tokens.json`, and fonts from `design/fonts/`.
5. Build the six screens for web (1280) and mobile (390), then compare them with `design/reference/`. Use the mobile layout below 600 px and make it fluid from 360 px.
6. Generate request and reply types from the backend's `/openapi.json`.
7. Add what the design lacks: Certificates section, Compile button, "Use this version", sign out, mobile Portfolio and GitHub fields, and empty, error, loading and "starting server" states.
8. Hide features outside the MVP (list in `PROJECT_SPEC.md`) and trim the landing page to match. Reword "Every resume picks it up", because old resumes do not change.
9. Finish with `docs/handoffs/PHASE_2_HANDOFF.md`, then **stop**. Do not begin Phase 3.
