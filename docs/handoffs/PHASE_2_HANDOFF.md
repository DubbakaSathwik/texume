# Phase 2 handoff: Frontend

## A. Phase
Phase 2, the website, on branch `phase-2-frontend`. Date: 23 Dec 2026 (UTC). The branch starts from `phase-1-backend`, because Phase 1 was not merged yet, so it contains both phases.

**Status: every screen is built and works with sample data in the browser.** It is not connected to the backend, Google or AI. That is Phase 3.

## B. Completed
- **Six screens for web and phone:** landing, create and edit profile, templates, My details, editor, AI fill
- **Added where the design had nothing:** Certificates, Compile, "Use this version", earlier versions, sign out, a resume list with delete, template comparison after import, Portfolio and GitHub on phones
- **States:** loading, "Starting the server", empty, offline, failed save, changed in another tab, compile error, not found
- **Editor:** highlighted LaTeX, saving while typing, error lines, AI fix, undo, last working PDF, PDF preview and download
- **Types** generated from the backend's own API description
- **Sample backend** in `frontend/src/lib/demo/`, for this phase only

## C and D. Verified, with results
38 browser tests (19 at 1280 px and 19 at 390 px) and 9 unit tests pass. Types, lint, formatting and the static build pass. `npm audit` reports 0 known vulnerabilities. Details are in `docs/TEST_REPORT.md`.

Screens were compared by eye with `design/reference/`, not pixel by pixel.

## E. Security review
- No secrets and no database access in the frontend.
- User text is shown as text, never as HTML. Profile links are checked as web addresses.
- Uploads are checked for type and size in the browser for convenience. The backend checks them again.
- The private-page redirects are a convenience only. The backend's token check is the real protection.
- Sample data, including anything typed, stays in that browser's local storage.

## F. Open issues
1. **Answers are samples.** Any pasted text sorts into the same three sections, and the PDF is one of six prepared files, so it does not show what was typed.
2. Real AI is still untested, because no NVIDIA key was available. A chat call was refused with 401.
3. Tested in Chromium only. Safari, Firefox and real phones are untested.
4. Unsaved text survives a lost connection while the page is open, but not after closing it. The browser warns first.
5. The footer still says "Sahithi".
6. `main` still holds only Phase 0.

## G. Structure
In `frontend/src/`: `app/` addresses, `screens/` one file per screen, `components/` shared parts, `lib/` logic.

- `lib/api/types.ts` defines the `Api` interface. `lib/api/index.ts` picks which one is used. This is the only line that joins the screens to the sample backend.
- Sizes in Tailwind classes are pixels (`p-14` is 14 px), so they read like the design files. Colours are in `app/globals.css`.
- Phone layout is below 600 px; side-by-side layout starts at 950 px.
- Resume pages use `/editor/?id=...`, because a static site cannot have unknown paths.

## H. Environment
The frontend needs no variables yet. Phase 3 adds the public backend address and public Firebase settings.

## I. Test accounts
None. The sample backend signs in "Asha Rao".

## J. Backend summary
Unchanged since Phase 1, except `backend/scripts/openapi.py`, which prints the API description. No Supabase in this stack.

## K. File storage summary
No R2 and no file storage.

## L. Checklist
- [x] Six screens at 1280 px and 390 px
- [x] No sideways scrolling at 360, 600, 768, 950 and 1440 px
- [x] Automatic accessibility rules pass on the main screens
- [x] Features outside the MVP are hidden, and the landing page does not promise them
- [x] Static build passes
- [ ] Owner has looked at the screens and sent changes
- [ ] Owner has merged Phases 1 and 2 and said to start Phase 3

## M. What remains
Phase 3 (integration), Phase 4 (deployment), and the real-AI checks from Phase 1.

## N. Instructions for Phase 3

### For the owner
1. **Look at the screens** and send any changes.
2. **Merge `phase-2-frontend` into `main`.** It includes Phase 1.
3. **Create the Firebase project:** at [console.firebase.google.com](https://console.firebase.google.com), create a project, open Authentication, and turn on Google. Then add a Web app and copy its config. That config is public and may be sent in chat. A service account key is secret and must never be.
4. **Add the NVIDIA key** to the `texume` cloud environment under Network secrets: host `integrate.api.nvidia.com`, header `Authorization`, prefix `Bearer`. Never put it in chat or in this repository.
5. **Decide the footer name.**
6. Say "Start Phase 3".

Phase 3 can begin without steps 3 and 4 by using the Firebase emulator and hand-written AI replies, but it cannot be finished without them.

### For the next Claude session
1. Read `CLAUDE.md`, `docs/PROJECT_STATE.md`, this file and `docs/ARCHITECTURE.md`.
2. Work on `phase-3-integration`, from the latest `main` if the owner has merged, otherwise from `phase-2-frontend`.
3. If the key is saved, run the real-AI tests (`docs/TEST_REPORT.md`) and fix prompts or models first.
4. Write the real client in `lib/api/` behind the same `Api` interface: Firebase token on each request, one refresh on 401, the backend's error format turned into `ApiError`, and status 0 when offline. Types are already generated (`npm run types`).
5. Switch `lib/api/index.ts` to it, then **delete `src/lib/demo/` and `public/demo/`**. The unit test that reads `templates.json` needs its own sample.
6. Add Firebase Google sign-in, with a redirect when pop-ups are blocked, and the emulator for tests. Clear in-memory data on sign out.
7. Wake both services as soon as the site opens, and retry while they start.
8. Keep unsaved edits in the browser until saved, and clear them on sign out.
9. Change the browser tests to run against the real backend, compiler, MongoDB and Firebase emulator (`scripts/test-services.sh`). Keep the error-state tests by intercepting requests.
10. Compare the live request and reply shapes with every screen. The sample backend is hand-written and may differ from the real one.
11. Finish with `docs/handoffs/PHASE_3_HANDOFF.md`, then **stop**. Do not begin Phase 4.
