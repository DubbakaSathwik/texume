# Phase 3 handoff: Integration

## A. Phase
Phase 3, joining the website to the backend, on branch `phase-3-integration`. Date: 23 Dec 2026 (UTC). `main` still held only Phase 0, so the branch contains Phases 1, 2 and 3.

**Status: the whole app works together on test services. One check is open, because it needs the owner's key:** real AI.

**Changed after the first version of this handoff:** the owner chose email and password with MongoDB only. Google sign-in and Firebase are removed.

## B. Completed
- Every screen uses the real backend. The sample backend and its files are deleted.
- Sign up, sign in and sign out with email and password. Accounts and sessions are in MongoDB
- Waking a sleeping server and compiler, with a "Starting the server" message
- Unsaved text kept in the browser, brought back after a closed tab, and removed on sign out
- "Keep mine" or "Use the other one" when two tabs changed the same text
- A site build stops when a setting is missing or unsafe
- Browser tests against the real backend, compiler and database

## C and D. Verified, with results
54 browser tests, 11 frontend unit tests and 204 backend tests pass. What they cover, and what was checked by hand, is in `docs/TEST_REPORT.md`. The compiler did not change, so its tests were not repeated.

## E. Security review
- Passwords are stored as Argon2id hashes, and session tokens as SHA-256. Neither appears in logs.
- Guessing is limited per email and per address. Accepted limits are listed in `docs/SECURITY.md`.
- Tested in the browser: a second person on the same computer cannot open the first one's resume, or see their unsaved text.
- Unsaved text sits in local storage while signed in. See `docs/SECURITY.md`.
- The request limit per network address became a setting. Its default is still 300 a minute.
- No keys or personal details were found in the changes before pushing.

## F. Open issues
1. **Real AI is untested.** NVIDIA still answers 401, so no key is saved. Sorting, filling, repair and import quality are unknown.
2. **No email service.** Emails are not verified, and there is no "forgot password". The owner can set a new one with `backend/scripts/set_password.py`. Changing a password in the app is not built.
3. Chromium only. Safari, Firefox and real phones are untested.
4. Nothing has run on Render or Atlas.
5. The footer still says "Sahithi".
6. "Delete my data" is not built. It is needed before opening to the public.

## G. Structure
- `frontend/src/lib/api/`: `client.ts` (one function per endpoint), `http.ts` (waking, tokens, errors), `account.ts` (remembers the session)
- `frontend/src/lib/`: `drafts.ts`, `use-autosave.ts`, `session.tsx`, `settings-check.ts`
- `backend/app/core/auth.py`, `app/api/account.py`: passwords, sessions and limits
- `frontend/e2e/fake-ai.mjs` and `scripts/e2e-backend.sh`: used only by the browser tests, on a new throwaway database each run

## H. Environment
`frontend/.env.development` holds public values for local work. The live site needs one public setting, `NEXT_PUBLIC_API_BASE_URL`. All Firebase settings are gone. New backend setting: `ADDRESS_REQUESTS_PER_MINUTE`.

## I. Test accounts
None. Create one with any email. The browser tests make a new person each time.

## J. Backend summary
New: `/auth/sign-up`, `/auth/sign-in`, `/auth/sign-out`, and the `sessions` collection. `users` now holds the password hash. Migration `m0001` was changed in place, because it had only run on throwaway databases. Access rules are as in Phase 1 (`docs/DATABASE.md`). There is no Supabase in this stack.

## K. File storage summary
No R2 and no file storage. PDFs are made when needed and not kept.

## L. Checklist
- [x] No sample backend remains
- [x] Sign in, paste, approve, fill, edit and download works at 1280 px and 390 px
- [x] The PDF contains the details typed in the test
- [x] Unsaved text survives a closed tab
- [x] Build refuses missing or unsafe settings
- [x] Sign up, sign in on a second device, and sign out work
- [ ] 10 real-AI tests run
- [ ] Owner has merged and said to start Phase 4

## M. What remains
The open AI check above, and Phase 4: automatic checks, deployment files, the deployment guide and the live link.

## N. Instructions for Phase 4

### For the owner
1. **Merge `phase-3-integration` into `main`.** It covers Phases 1 to 3.
2. **Add the NVIDIA key** to the `texume` cloud environment under Network secrets: host `integrate.api.nvidia.com`, header `Authorization`, prefix `Bearer`. Never put it in chat or in this repository.
3. **Decide the footer name.**
4. Say "Start Phase 4".

Atlas and Render accounts are needed later in Phase 4. The deployment guide will give each step.

### For the next Claude session
1. Read `CLAUDE.md`, `docs/PROJECT_STATE.md`, this file, `docs/SECURITY.md` and `docs/TEST_REPORT.md`.
2. Work on `phase-4-deployment`, from the latest `main` if the owner has merged, otherwise from `phase-3-integration`.
3. If the key is saved, run the real-AI tests first and fix prompts or models.
4. GitHub Actions: lint, types, unit, backend, compiler and browser tests; code, dependency and secret scanning; image builds. Deploy from `main` only after all pass, using Render deploy hooks, then check `/health` and the site. Add Dependabot and a weekly scan.
5. `render.yaml`: the static site, the backend and the compiler. Turn Render's own automatic deploy off, so only checked code goes live. Set security headers, including a content policy that allows the backend and what PDF.js needs.
6. Ask the owner whether to add an email service. It would allow "forgot password" and checking that emails are real. Recommend it before opening to the public.
7. Decide how migrations run against Atlas, and write export instructions, because Atlas Free has no backups.
8. Recheck the Pillow finding in `docs/SECURITY.md`. Add a privacy note, because resume text goes to NVIDIA.
9. Write the deployment guide for the owner. The owner merges, creates accounts and enters keys. Never deploy directly.
10. After the owner deploys, run the pre-launch checklist and try the whole journey on a real phone and a computer.
11. Finish with `docs/handoffs/PHASE_4_HANDOFF.md`, then **stop**.
