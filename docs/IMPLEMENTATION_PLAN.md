# Implementation plan

Stop after each phase for the owner. Status: `done`, `todo`, or as written.

## Phase 0: Foundation
| Task | Status |
|---|---|
| P0-1 Inspect inputs, confirm selections | done |
| P0-2 Spec, matrix, architecture, decisions, state | done |
| P0-3 Trials: LaTeX speed and memory, LaTeX safety, driver choice | done |
| P0-4 Create the GitHub repository and push | done |

## Phase 1: Backend
| Task | Needs | Done when | Status |
|---|---|---|---|
| P1-1 Compiler service and Dockerfile | none | Good, broken and harmful file tests pass | done |
| P1-2 Three templates and escaping | P1-1 | Compile with short, long, missing and special-character content | done |
| P1-3 Backend skeleton: settings, errors, logging, limits, CORS, health | none | Starts, tests pass | done |
| P1-4 Migrations, validators, indexes | P1-3 | Run twice safely on a real MongoDB | done |
| P1-5 Sign-in checks | P1-3 | Missing, bad and expired tokens refused. Firebase replaced by email and password on 23 Dec 2026 | done |
| P1-6 Repositories and access rules | P1-4, P1-5 | User A cannot read, change or delete B's data; direct-access check works | done |
| P1-7 Profile and section endpoints, approve and discard | P1-6 | Version rules tested | done |
| P1-8 AI provider, daily limit, fact check | P1-6 | Works with a fake provider; real call tested once a key exists | built, real AI untested |
| P1-9 AI sorting | P1-7, P1-8 | Five histories, nothing invented or lost | built, real AI untested |
| P1-10 Resumes, fill and compile endpoints | P1-2, P1-8 | Filled resume compiles | done |
| P1-11 AI repair and template import | P1-10 | 3-attempt limit; fallback works; samples tried | built, real AI untested |
| P1-12 Backend docs and Phase 1 handoff | all | `DATABASE.md`, `SECURITY.md`, `TEST_REPORT.md`, `.env.example` | done |

## Phase 2: Frontend
Foundation and tokens; shared components; six screens for web and mobile; added controls (Certificates, Compile, "Use this version", sign out); all states; accessibility; static build.
**Done when:** screens match `design/reference/` and the static build passes.
**Status:** done, on sample data. The sample data was removed in Phase 3.

## Phase 3: Integration
Sign-in, API client, every screen on real data, offline edits, wake-up handling, full journeys on web and phone.
**Done when:** the first-visit journey works with real services and no sample data remains.
**Status:** built and tested on the test services. Open: real AI (needs the key).

## Phase 4: Testing, security, CI/CD
Full test suites, security review, GitHub Actions (quality, tests, security, build, deploy, check), Dependabot, weekly scan, `render.yaml`, deployment guide, final handoff.
**Done when:** checks pass on GitHub and the live link works after the owner merges.
**Status:** files, checks and guide done. Open: the owner's merge and accounts, the live link, real AI.

## Phase 5: Editor
Run and see errors, AI help and changes, full screen, print. **Status:** done and live.

## Phase 6: Sections
Eleven sections, checklist, order, AI advice, one file per section, page margins. **Status:** done, waits for the owner's merge.

## Phase 7: ATS review
Role and job description, reviews by Gemini, Groq and NVIDIA, and one review of the three. **Status:** todo. Steps are in `handoffs/PHASE_6_HANDOFF.md`.

## Phase 8: History and automatic saving
Owner, 24 Dec 2026: each person's edited resumes are kept in MongoDB in their profile for 30 days, so that work is easy to resume; everything saves by itself, with an auto-save button; nothing is lost when the internet or something else fails. **Status:** todo. Steps are in `handoffs/PHASE_6_HANDOFF.md`.
