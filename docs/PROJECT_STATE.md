# Project state

| Item | Value |
|---|---|
| Project | Texume |
| Last completed phase | 4. Live on Render as one service |
| Current state | One service, merged and live. New AI services and sidebar templates are ready to merge |
| Branch | `gemini-and-sidebars`, not merged yet. It includes `import-pdf-layout` |
| Next task | Owner adds two keys in Render, merges and deploys; then check import on the live site |
| Selections | Render, one Docker service (A1), Atlas Free (C1), email and password sign-in (E1, no Firebase), no file storage (D1), 60 users, public `DubbakaSathwik/texume`, deploy from `main` (F1) |
| Tests | See `docs/TEST_REPORT.md`. Real-AI tests are run by hand |
| CI | Runs on every push. The deploy job has not run yet |
| Migrations | `m0001_validators_and_indexes`; run only on throwaway databases |
| Last checkpoint | Phase 4 handoff |

## Owner actions
1. In Render, add `GEMINI_API_KEY` and `GROQ_API_KEY`. Keep `NVIDIA_API_KEY`.
2. Merge `gemini-and-sidebars` into `main`, then deploy the latest commit by hand.
3. Turn on billing for Gemini before real people upload resumes.

## Open questions
Gemini billing; NVIDIA terms for public use; the Texume name; an email service.

## Blockers
None.
