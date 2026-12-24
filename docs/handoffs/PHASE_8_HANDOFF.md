# Phase 8 handoff: history and auto-save

## A. Phase
Phase 8, on branch `phases-6-to-8`. Date: 24 Dec 2026 (UTC). The last planned phase.

## B. Completed
- **History:** every person has their own, in the account menu, on Templates and in the editor. Each version can be viewed as a PDF and brought back; bringing back can be undone.
- **30 days:** MongoDB removes earlier versions, unfinished work and reviews by itself. **Resumes are not removed**; they stay until the person deletes them.
- **Auto-save switch** in the editor and My details, on by default. When off, "Save now" appears, and text waits in the browser.
- **Unfinished work is saved too:** pasted history, profile form, AI fill answers and the ATS form. It is there after a reload and on another device.
- **No connection:** text stays in the browser and is sent when the connection returns.

## C and D. Verified, with results
See `docs/TEST_REPORT.md`.

## E. Security review
- Versions and drafts are read and changed only by their owner; tested with two people.
- Draft names are limited to four known places, and those of a resume need that resume.
- Deleting a resume deletes its versions, drafts and review at once. Signing out removes text waiting in the browser.

## F. Open issues
1. Typing within 10 minutes is one version. At most 60 versions for each resume, 400 for each person; the oldest go first.
2. With no connection, an open page keeps working, but a closed one cannot be opened.
3. Text typed with auto-save off, or offline, is only in that browser until it is saved. Signing out removes it.
4. Resumes from before this phase have no history until their next change.
5. The switch is remembered for each browser, not for the account.
6. Still open from before: "Delete my data", email service, change password, Gemini billing.

## G. Structure
`backend/app/repositories/history.py`, `backend/app/api/history.py`, `frontend/src/screens/history.tsx`, `frontend/src/lib/use-kept.ts`, `frontend/src/lib/auto-save.ts`, `frontend/src/components/auto-save.tsx`.

## H. Environment
Nothing new.

## I. Test accounts
None kept.

## J. Backend summary
Migration `m0003_reviews_and_history` adds `versions`, `drafts` and `reviews`, and runs by itself at the next deploy. It needs the Atlas role `dbAdmin`, as before. After people use the new version, do not go back to an older one: it cannot read the new sections from `m0002`.

## K. File storage
None.

## L. Checklist
- [x] Versions are kept, shown and brought back
- [x] MongoDB's 30-day removal is set on all three collections
- [x] Works offline, after a reload and on a second device
- [ ] Merged and deployed by the owner
- [ ] Checked on the live site

## M and N. Next
No phase is planned. After the deploy: check `/health`, open an old resume, change it, and look at History. Good next steps, for the owner to choose: "Change password", "Delete my data", Gemini billing, protecting `main`.
