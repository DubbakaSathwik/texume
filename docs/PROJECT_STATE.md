# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 6. Sections: checklist, order, AI advice, section files, margins |
| Current state | Phase 5 is live. Phase 6 is ready to merge |
| Branch | `phase-6-sections`, not merged yet |
| Next task | Owner merges and deploys Phase 6, then says "Start Phase 7" (ATS review). Phase 8 is history and automatic saving |
| Selections | Render, one Docker service (A1), Atlas Free (C1), email and password sign-in (E1, no Firebase), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | See `docs/TEST_REPORT.md`. Real-AI tests are run by hand |
| CI | Runs on every push. The deploy job has not run yet |
| Migrations | `m0001` is live. `m0002_more_sections` runs when Phase 6 is deployed |
| Last checkpoint | Phase 6 handoff |

## Owner actions
1. Merge `phase-6-sections` into `main`, then deploy the latest commit by hand.
2. Turn on billing for Gemini before real people upload resumes.

## Open questions
Gemini billing; NVIDIA terms for public use; the Texume name; an email service.

## Blockers
None.
