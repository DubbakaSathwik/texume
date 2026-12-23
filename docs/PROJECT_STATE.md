# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 3, Integration, on test services. Real AI and a real Google account still open |
| Current state | **Stopped, waiting for the owner before Phase 4** |
| Branch | `phase-3-integration`, which includes Phases 1 and 2. None is merged |
| Next task | Real-AI tests if the key is saved, then Phase 4 |
| Selections | Render (A1, B3), Atlas Free (C1), Google sign-in (E2), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | 191 backend, 31 compiler (Phase 1), 50 browser and 15 unit passed; 10 real-AI tests not run |
| CI | Not created, not yet run on GitHub |
| Migrations | `m0001_validators_and_indexes`; run only on throwaway databases |
| Last checkpoint | Phase 3 handoff |

## Owner actions
1. Merge `phase-3-integration` into `main`. It covers Phases 1 to 3.
2. Create the Firebase project with Google sign-in, and send its public web config.
3. Add the NVIDIA key to the `texume` environment (steps in the Phase 3 handoff).
4. Decide the footer name.
5. Say "Start Phase 4".

## Open questions
Footer name; NVIDIA terms for public use; the Texume name.

## Blockers
Real-AI checks need the NVIDIA key. A real sign-in needs the Firebase project. Going live needs both, and Atlas and Render accounts.
