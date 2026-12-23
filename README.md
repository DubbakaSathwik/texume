# Texume

Paste your story. Get a resume.

Texume sorts a person's history into sections with AI, fills a LaTeX template from them, and exports a PDF.

**Status:** Phase 0 (foundation) complete. No application code yet.

| Part | Technology | Host |
|---|---|---|
| `frontend/` | Next.js static export, React, TypeScript, Tailwind | Render Static Site |
| `backend/` | FastAPI, Pydantic, PyMongo Async | Render (Docker) |
| `compiler/` | FastAPI and pdfLaTeX | Render (Docker) |
| Data | MongoDB Atlas | Atlas Free |
| Sign-in | Firebase Auth, Google | Firebase |
| AI | NVIDIA API | NVIDIA |

Documents, all in `docs/`:
[state](docs/PROJECT_STATE.md), [spec](docs/PROJECT_SPEC.md), [features](docs/FEATURE_MATRIX.md), [architecture](docs/ARCHITECTURE.md), [tasks](docs/IMPLEMENTATION_PLAN.md), [decisions](docs/DECISIONS.md), [handoffs](docs/handoffs/).

Setup and run instructions will be added in Phase 1, when there is something to run.
