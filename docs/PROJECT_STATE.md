# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 2, Frontend, on sample data. Real-AI checks from Phase 1 still open (no key yet) |
| Current state | **Stopped, waiting for the owner before Phase 3** |
| Branch | `phase-2-frontend`, which includes `phase-1-backend`. Neither is merged |
| Next task | Real-AI tests if the key is saved, then Phase 3 |
| Selections | Render (A1, B3), Atlas Free (C1), Google sign-in (E2), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | Phase 1: 191 backend and 31 compiler passed; 10 real-AI tests not run. Phase 2: 38 browser and 9 unit pass |
| CI | Not created, not yet run on GitHub |
| Migrations | `m0001_validators_and_indexes`; run only on throwaway databases |
| Last checkpoint | Phase 2 handoff |

## Owner actions
1. Add the NVIDIA key to the `texume` environment (steps in the Phase 2 handoff).
2. Look at the screens, then merge `phase-2-frontend`.
3. Create the Firebase project with Google sign-in.
4. Decide the footer name.
5. Say "Start Phase 3".

## Open questions
Footer name; NVIDIA terms for public use; the Texume name.

## Blockers
Real-AI checks need the NVIDIA key. Finishing Phase 3 needs the Firebase project too.
