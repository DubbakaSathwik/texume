# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 4, Checks, security and deployment files. Not online yet |
| Current state | Phase 4 merged. Three services were partly set up on Render; the owner then chose one service |
| Branch | `one-service`, not merged yet. It includes the guide fix from `fix-atlas-roles` |
| Next task | Owner follows `docs/DEPLOYMENT.md`; then check the live site, and run the real-AI tests |
| Selections | Render, one Docker service (A1), Atlas Free (C1), email and password sign-in (E1, no Firebase), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | See `docs/TEST_REPORT.md`. 10 real-AI tests not run |
| CI | Runs on every push. The deploy job has not run yet |
| Migrations | `m0001_validators_and_indexes`; run only on throwaway databases |
| Last checkpoint | Phase 4 handoff |

## Owner actions
1. In Render, disconnect the old Blueprint and delete `texume-api` and `texume-compiler`.
2. Merge `one-service` into `main`, then follow `docs/DEPLOYMENT.md` from step 4. Atlas is done.

## Open questions
NVIDIA terms for public use; the Texume name; an email service.

## Blockers
Going live needs the owner's Atlas, Render and NVIDIA accounts.
