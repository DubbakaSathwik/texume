# Texume

Paste your story. Get a resume.

Texume sorts a person's history into sections with AI, fills a LaTeX template from them, and exports a PDF.

**Status:** Phase 1 (backend) is built. The AI parts have not been tested with a real AI model yet. The website is Phase 2.

| Part | Technology | Host |
|---|---|---|
| `frontend/` (not started) | Next.js static export, React, TypeScript, Tailwind | Render Static Site |
| `backend/` | FastAPI, Pydantic, PyMongo Async | Render (Docker) |
| `compiler/` | FastAPI and pdfLaTeX | Render (Docker) |
| Data | MongoDB Atlas | Atlas Free |
| Sign-in | Firebase Auth, Google | Firebase |
| AI | NVIDIA API | NVIDIA |

## Run the backend on your computer

You need [Docker](https://www.docker.com/products/docker-desktop/), [Node.js](https://nodejs.org) and [uv](https://docs.astral.sh/uv/). On Windows, use WSL.

Start the database, sign-in emulator and compiler:

```bash
scripts/test-services.sh start
```

Create your settings file. Then open it and set `COMPILER_SHARED_SECRET` to `local-test-secret-local-test-secret`, the value the script uses:

```bash
cp backend/.env.example backend/.env
```

Prepare the database:

```bash
cd backend && uv sync && uv run python -m migrations.run
```

Start the API, then open http://localhost:8000/docs:

```bash
cd backend && uv run uvicorn app.main:create_app --factory --port 8000
```

Tests: see [the test report](docs/TEST_REPORT.md).

## Documents
[State](docs/PROJECT_STATE.md), [spec](docs/PROJECT_SPEC.md), [features](docs/FEATURE_MATRIX.md), [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [security](docs/SECURITY.md), [tests](docs/TEST_REPORT.md), [tasks](docs/IMPLEMENTATION_PLAN.md), [decisions](docs/DECISIONS.md), [handoffs](docs/handoffs/).
