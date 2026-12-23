# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 4, Checks, security and deployment files. Not online yet |
| Current state | **Stopped, waiting for the owner to merge and deploy** |
| Branch | `phase-4-deployment`, which includes Phases 1 to 3. None is merged |
| Next task | Owner follows `docs/DEPLOYMENT.md`; then check the live site, and run the real-AI tests |
| Selections | Render (A1, B3), Atlas Free (C1), email and password sign-in (E1, no Firebase), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | See `docs/TEST_REPORT.md`. 10 real-AI tests not run |
| CI | Runs on every push. The deploy job has not run yet |
| Migrations | `m0001_validators_and_indexes`; run only on throwaway databases |
| Last checkpoint | Phase 4 handoff |

## Owner actions
1. Merge `phase-4-deployment` into `main`. It covers Phases 1 to 4.
2. Follow `docs/DEPLOYMENT.md`: Atlas, NVIDIA key, Render, deploy hooks, branch protection.
3. Decide the footer name.

## Open questions
Footer name; NVIDIA terms for public use; the Texume name; an email service.

## Blockers
Going live needs the owner's Atlas, Render and NVIDIA accounts.
