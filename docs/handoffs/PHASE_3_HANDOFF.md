# Phase 3 handoff: Integration

## A. Phase
Phase 3, joining the website to the backend, on branch `phase-3-integration`. Date: 23 Dec 2026 (UTC). `main` still held only Phase 0, so the branch contains Phases 1, 2 and 3.

**Status: the whole app works together on test services. Two checks are open, because they need the owner's accounts:** a real Google sign-in and real AI.

## B. Completed
- Every screen uses the real backend. The sample backend and its files are deleted.
- Google sign-in through Firebase, with a redirect when the browser blocks windows, token renewal, and sign out across tabs
- Waking a sleeping server and compiler, with a "Starting the server" message
- Unsaved text kept in the browser, brought back after a closed tab, and removed on sign out
- "Keep mine" or "Use the other one" when two tabs changed the same text
- A site build stops when a setting is missing or unsafe
- Browser tests against the real backend, compiler, database and Firebase emulator

## C and D. Verified, with results
50 browser tests, 15 frontend unit tests and 191 backend tests pass. What they cover, and what was checked by hand, is in `docs/TEST_REPORT.md`. The compiler did not change, so its tests were not repeated.

## E. Security review
- The pretend sign-in for local work cannot be built into a site with a public backend.
- Tested in the browser: a second person on the same computer cannot open the first one's resume, or see their unsaved text.
- Unsaved text sits in local storage while signed in. See `docs/SECURITY.md`.
- The request limit per network address became a setting. Its default is still 300 a minute.
- No keys or personal details were found in the changes before pushing.

## F. Open issues
1. **Real AI is untested.** NVIDIA still answers 401, so no key is saved. Sorting, filling, repair and import quality are unknown.
2. **A real Google account is untested.** The Google window was tried once with the emulator's account page. The redirect has only a unit test, and needs the `/__/auth/` step below to work in browsers that block third-party storage.
3. Chromium only. Safari, Firefox and real phones are untested.
4. Nothing has run on Render or Atlas.
5. The footer still says "Sahithi".
6. "Delete my data" is not built. It is needed before opening to the public.

## G. Structure
- `frontend/src/lib/api/`: `client.ts` (one function per endpoint), `http.ts` (waking, tokens, errors), `account.ts` (the only Firebase code)
- `frontend/src/lib/`: `drafts.ts`, `use-autosave.ts`, `session.tsx`, `settings-check.ts`
- `frontend/e2e/fake-ai.mjs` and `scripts/e2e-backend.sh`: used only by the browser tests, on a new throwaway database each run

## H. Environment
`frontend/.env.development` holds public values for local work. The live site needs five public settings, listed in `docs/ARCHITECTURE.md`. New backend setting: `ADDRESS_REQUESTS_PER_MINUTE`.

## I. Test accounts
Local only: "Continue with Google" signs in `asha@example.com` on the emulator. The browser tests make a new pretend person each time.

## J. Backend summary
No new endpoints or database changes. MongoDB collections, access rules and migrations are as in Phase 1 (`docs/DATABASE.md`). There is no Supabase in this stack.

## K. File storage summary
No R2 and no file storage. PDFs are made when needed and not kept.

## L. Checklist
- [x] No sample backend remains
- [x] Sign in, paste, approve, fill, edit and download works at 1280 px and 390 px
- [x] The PDF contains the details typed in the test
- [x] Unsaved text survives a closed tab
- [x] Build refuses missing or unsafe settings
- [ ] Real Google account signs in
- [ ] 10 real-AI tests run
- [ ] Owner has merged and said to start Phase 4

## M. What remains
The two open checks above, and Phase 4: automatic checks, deployment files, the deployment guide and the live link.

## N. Instructions for Phase 4

### For the owner
1. **Merge `phase-3-integration` into `main`.** It covers Phases 1 to 3.
2. **Create the Firebase project:** at [console.firebase.google.com](https://console.firebase.google.com), create a project, open Authentication, and turn on Google. Then add a Web app and copy its config. That config is public and may be sent in chat. A service account key is secret and must never be.
3. **Add the NVIDIA key** to the `texume` cloud environment under Network secrets: host `integrate.api.nvidia.com`, header `Authorization`, prefix `Bearer`. Never put it in chat or in this repository.
4. **Decide the footer name.**
5. Say "Start Phase 4".

Atlas and Render accounts are needed later in Phase 4. The deployment guide will give each step.

### For the next Claude session
1. Read `CLAUDE.md`, `docs/PROJECT_STATE.md`, this file, `docs/SECURITY.md` and `docs/TEST_REPORT.md`.
2. Work on `phase-4-deployment`, from the latest `main` if the owner has merged, otherwise from `phase-3-integration`.
3. If the key is saved, run the real-AI tests first and fix prompts or models.
4. GitHub Actions: lint, types, unit, backend, compiler and browser tests; code, dependency and secret scanning; image builds. Deploy from `main` only after all pass, using Render deploy hooks, then check `/health` and the site. Add Dependabot and a weekly scan.
5. `render.yaml`: the static site, the backend and the compiler. Turn Render's own automatic deploy off, so only checked code goes live. Set security headers, including a content policy that allows Firebase, Google sign-in, the backend, and what PDF.js needs.
6. **Redirect sign-in:** rewrite `/__/auth/*` on the site to `https://<project>.firebaseapp.com/__/auth/*` and use the site's own domain as the auth domain. Check Firebase's current redirect guidance first. Add the site to Firebase's authorized domains and to the Google client's redirect addresses.
7. Decide how migrations run against Atlas, and write export instructions, because Atlas Free has no backups.
8. Recheck the Pillow finding in `docs/SECURITY.md`. Add a privacy note, because resume text goes to NVIDIA.
9. Write the deployment guide for the owner. The owner merges, creates accounts and enters keys. Never deploy directly.
10. After the owner deploys, run the pre-launch checklist and try a real Google account on a phone and a computer.
11. Finish with `docs/handoffs/PHASE_4_HANDOFF.md`, then **stop**.
