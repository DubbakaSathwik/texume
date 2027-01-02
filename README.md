# Texume

Paste your story. Get a resume.

![Texume home page, with a sample resume](docs/images/home.jpg)

Texume sorts a person's history into sections with AI, fills a LaTeX template from them, and exports a PDF.

**Status:** Built, tested and ready to put online (Phase 4). Real AI and the live hosts have not been tried yet. To go live, follow [the deployment guide](docs/DEPLOYMENT.md).

| Part | Technology | Host |
|---|---|---|
| `frontend/` | Next.js static export, React, TypeScript, Tailwind | Render, one Docker service |
| `backend/` | FastAPI, Pydantic, PyMongo Async | The same service |
| `compiler/` | FastAPI and pdfLaTeX | The same service |
| Data | MongoDB Atlas | Atlas Free |
| Sign-in | Email and password, kept in MongoDB | Backend |
| AI | Gemini reads pictures, Groq does text and LaTeX, NVIDIA is the backup | Their APIs |

## Run it on your computer

You need [Docker](https://www.docker.com/products/docker-desktop/), [Node.js](https://nodejs.org) and [uv](https://docs.astral.sh/uv/). On Windows, use WSL.

Start the database and compiler:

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

Start the API and leave it running:

```bash
cd backend && uv run uvicorn app.main:create_app --factory --port 8000
```

In a second terminal, start the website, then open http://localhost:3000:

```bash
cd frontend && npm ci && npm run dev
```

Create an account with any email and password; it stays on your computer. The AI buttons need `GEMINI_API_KEY`, `GROQ_API_KEY` or `NVIDIA_API_KEY` in `backend/.env`; everything else works without it.

The test database is emptied each time `test-services.sh` starts, so run the "Prepare the database" step again after it.

Tests: see [the test report](docs/TEST_REPORT.md).

## Documents
[Deployment](docs/DEPLOYMENT.md), [state](docs/PROJECT_STATE.md), [spec](docs/PROJECT_SPEC.md), [features](docs/FEATURE_MATRIX.md), [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [security](docs/SECURITY.md), [tests](docs/TEST_REPORT.md), [tasks](docs/IMPLEMENTATION_PLAN.md), [decisions](docs/DECISIONS.md), [handoffs](docs/handoffs/).
