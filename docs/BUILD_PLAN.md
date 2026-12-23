# Texume phase-wise build plan

Status: overview from planning. `IMPLEMENTATION_PLAN.md` has the current tasks and status. This replaces the earlier plan (Clerk, Vite, Cloud Run).

## Selections

| Item | Choice | Status |
|---|---|---|
| Frontend | Next.js static export on Render Static Site | Render chosen by you; static site proposed |
| Backend | FastAPI on Render, free Docker service | Chosen by you |
| Compiler | Separate free Docker service on Render, no user data or database/AI keys | Proposed |
| Database | MongoDB Atlas Free | Proposed default |
| Sign-in | Firebase Auth, Google only | Firebase chosen by you; Google only proposed |
| AI | NVIDIA API, called only from the backend | Chosen by you |
| File storage | None. LaTeX code is saved, PDFs are made again when needed | Proposed default |
| Repository | Public GitHub repository `DubbakaSathwik/texume` | Created by you |
| Deployment | Automatic from `main` after all checks pass | Proposed default |
| AI limit | 30 AI actions per user per day, configurable | Proposed |
| Footer name | "Sahithi" as designed, until you confirm | Open |

## Phase 0: Foundation

- Create the repository: `frontend/`, `backend/`, `compiler/`, `.github/workflows/`
- Write the requirements, feature matrix, architecture, decisions and project state documents
- Design the data model and API

**You:** create the GitHub repository (done).
**Done when:** every MVP feature is linked to its screens, API, access rules and tests.

## Phase 1: Backend

1. **Compiler:** LaTeX to PDF or a clear error; no shell escape; limits on time, memory, output size and file access; one compile at a time in a queue
2. **Templates:** Classic, Centered, Banner, with special characters escaped
3. **Database:** collections, validators, indexes, repeatable migrations
4. **Sign-in:** Firebase token checks on every private request
5. **Access rules:** every query limited to the signed-in user
6. **AI sorting:** pasted text to sections, old and updated versions, nothing used until approved
7. **AI fill:** pick sections, ask about gaps, place content in the template
8. **AI repair and template import:** up to 3 attempts, then a safe fallback
9. **Limits:** daily AI cap, rate limits, upload size and file type checks

**You:** Firebase project with Google sign-in; NVIDIA key through a secure form.
**Done when:** backend tests pass, harmful LaTeX is blocked, one user cannot open another's data, and five sample histories sort with nothing invented.

## Phase 2: Frontend

1. Design system: colours, fonts, icons, shared components
2. Six screens, web and mobile: Landing, Create profile, Templates, My details, Editor, AI fill
3. Additions: Certificates section, Compile button, "Use this version", sign out, mobile Portfolio and GitHub fields
4. Empty, loading, error and "starting server" states
5. Features after the MVP hidden, landing page claims trimmed to match
6. Keyboard use, focus, contrast and reduced motion

**You:** look at the screens and send any changes.
**Done when:** screens match the reference pictures and the static build succeeds.

## Phase 3: Integration

- Connect every screen to the real backend and remove all sample data
- Wake both Render services when the app opens
- Keep unsaved edits on the device if the connection drops
- Run the full path: sign in, paste, approve, fill, edit, compile, download
- Run template import from a picture and a PDF

**You:** nothing required.
**Done when:** the full path works on web and phone sizes with real data.

## Phase 4: Testing, security and deployment setup

- Full unit, integration and browser tests
- Security review and dependency, secret and code scans
- GitHub Actions: quality, tests, security, build, deploy, check after deploy
- `render.yaml` for all three services
- Setup guide, test report, security notes and handoff

**You:** MongoDB Atlas and Render accounts; enter keys in Render; add GitHub secrets; merge to `main`.
**Done when:** all checks pass on GitHub and a new user gets from sign-in to PDF on the live link.

## After the MVP

1. Delete my data (needed before opening to the public)
2. ATS score and AI help
3. Four more templates and filters
4. File attachments (needs file storage)
5. Several profiles, starting from an old resume, `.txt` files

## Risks

- Render's free services sleep after 15 idle minutes and share 750 hours a month.
- LaTeX was tested only in a simulation of Render's free CPU, not on Render itself.
- NVIDIA's free access may not allow production use. Check its terms before a public launch.
- Resumes are personal data sent to NVIDIA, so the app needs a privacy note.
- Template import is the least certain feature.
