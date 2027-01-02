# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 8. History and auto-save. Phases 6, 7 and 8 were built together |
| Current state | Phases 1 to 8 are live. Phase 9, a separate landing page in `landing/`, is ready to merge |
| Branch | `landing-page`, one pull request, not merged yet |
| Next task | Owner merges, then creates a static site in Render. See the Phase 9 handoff |
| Selections | Render, one Docker service (A1), Atlas Free (C1), email and password sign-in (E1, no Firebase), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | See `docs/TEST_REPORT.md`. Real-AI tests are run by hand |
| CI | Runs on every push. The deploy job has not run yet |
| Migrations | `m0001` is live. `m0002` and `m0003` run at the next deploy |
| Last checkpoint | Phase 9 handoff |

## Owner actions
1. Merge `landing-page` into `main`, then follow `docs/handoffs/PHASE_9_HANDOFF.md`.
2. Turn on billing for Gemini before real people upload resumes.

## Open questions
Gemini billing; NVIDIA terms for public use; the Texume name; an email service.

## Blockers
None.
