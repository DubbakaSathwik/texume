# Phase 0 handoff: Foundation

## A. Phase
Phase 0: understanding, discovery and architecture. Date: 23 Dec 2026 (UTC).

## B. Completed
- Read the product plan and the design package
- Recorded selections, 16 functional and 9 non-functional requirements, and 18 MVP features
- Designed the data model, access rules, API, AI flow and compiler safety
- Broke Phase 1 into 12 ordered tasks
- Created the folder structure and copied in the design and product plan

**Not built:** any application code, tests, CI or cloud resources.

## C and D. Checked, with results
These were trials on the build machine, not automated tests.

| Trial | Result |
|---|---|
| One-page resume, no CPU limit | 0.29 s, 39 MB |
| Same resume at 0.1 CPU, three runs | 2.98 s, 3.40 s, 2.90 s; 39 MB |
| Read `/etc/passwd`, `/proc/self/environ`, a parent folder | Blocked, no PDF |
| Write outside the folder | Blocked |
| Run a shell command | Not run |
| Endless loop | Stopped by a 5 s limit |
| NVIDIA model list | Reachable, 33 models |
| Chosen NVIDIA models without a key | Refused with 401, as expected; model quality untested |

Not checked: anything on Render, Atlas or Firebase; real AI output; long resumes; several compiles at once.

## E. Security review
Design only. Main risks covered in `ARCHITECTURE.md`: untrusted LaTeX, one user reaching another's data, instructions hidden in pasted text, leaked keys, unsafe uploads.

## F. Open issues
- The repository is public: everything pushed, including these plans, can be read by anyone. Turning on branch protection for `main` is planned for Phase 4
- Footer name: "Sahithi" or another
- NVIDIA's terms for public use are unconfirmed
- The compiler must have a public address on Render's free plan, so it relies on a shared secret
- Render's Blueprint and deploy-hook settings still need checking against its docs in Phase 4
- Template import quality is unknown until tested with a key

## G. Files
`CLAUDE.md` (working rules), `docs/PROJECT_SPEC.md`, `FEATURE_MATRIX.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `DECISIONS.md`, `PROJECT_STATE.md`, `design/`, `docs/product/`.

## H. Environment
Variables are planned in `ARCHITECTURE.md`. None are set.

## I. Test accounts
None.

## J. Backend summary
No Supabase in this stack. Planned: 7 MongoDB collections, access enforced in the repository layer in place of RLS, Firebase tokens checked on every private request. No migrations exist.

## K. File storage summary
No R2 and no file storage. PDFs are made on demand and import pictures are not saved.

## L. Checklist
- [x] Inputs inspected
- [x] Selections recorded
- [x] Requirements, features, architecture and tasks documented
- [x] LaTeX feasibility and basic safety tried
- [x] Repository created and Phase 0 pushed
- [ ] Owner has said to start Phase 1

## M. What remains
Phases 1 to 4. Next is Phase 1, the backend.

## N. Instructions for Phase 1

### For the owner
1. Repository: done, `DubbakaSathwik/texume`.
2. Reply "Start Phase 1".
3. Create a Firebase project: [console.firebase.google.com](https://console.firebase.google.com), **Add project**, then **Authentication**, **Sign-in method**, enable **Google**. This is only needed to test real sign-in; the emulator covers the rest.
4. Get an NVIDIA API key from [build.nvidia.com](https://build.nvidia.com). Enter it in the secure form when it opens. Do not paste it in chat.

Work can start after step 2. Steps 3 and 4 can follow during the phase.

### For the next Claude session
1. Read `CLAUDE.md`, `docs/PROJECT_STATE.md`, this file, `docs/ARCHITECTURE.md` and `docs/IMPLEMENTATION_PLAN.md`.
2. Work on branch `phase-1-backend`, in task order P1-1 to P1-12.
3. The compiler image needs `texlive-latex-recommended`, `texlive-latex-extra`, `texlive-fonts-recommended` and `lmodern`. `enumitem` is in the extra package.
4. Start the LaTeX process with an empty environment, `openin_any=p` and `openout_any=p`. Turn the Phase 0 trials into automated tests.
5. Use PyMongo's `AsyncMongoClient`, not Motor.
6. Test against a real MongoDB and the Firebase emulator. If either cannot run on the machine, say so in the handoff.
7. Finish with `docs/handoffs/PHASE_1_HANDOFF.md`, then **stop**. Do not begin Phase 2.
