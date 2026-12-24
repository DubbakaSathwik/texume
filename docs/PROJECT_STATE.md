# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 5. Editor: run, AI help, print, full screen |
| Current state | Live with Gemini, Groq and NVIDIA. Phase 5 is ready to merge |
| Branch | `phase-5-editor`, not merged yet |
| Next task | Owner merges and deploys Phase 5, then says "Start Phase 6" (sections) |
| Selections | Render, one Docker service (A1), Atlas Free (C1), email and password sign-in (E1, no Firebase), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | See `docs/TEST_REPORT.md`. Real-AI tests are run by hand |
| CI | Runs on every push. The deploy job has not run yet |
| Migrations | `m0001_validators_and_indexes`; run only on throwaway databases |
| Last checkpoint | Phase 5 handoff |

## Owner actions
1. Merge `phase-5-editor` into `main`, then deploy the latest commit by hand.
2. Turn on billing for Gemini before real people upload resumes.

## Open questions
Gemini billing; NVIDIA terms for public use; the Texume name; an email service.

## Blockers
None.
