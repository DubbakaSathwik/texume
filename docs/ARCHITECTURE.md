# Architecture

```
Browser: static Next.js app
   v  same address; Authorization: Bearer <session token>
One Render service (Docker, started by scripts/start.sh)
   API: FastAPI, user 10002. Also serves the finished website
      |-- MongoDB Atlas    all saved data
      |-- Gemini (import), Groq (sort, fill, repair), NVIDIA (backup)
      v  127.0.0.1:8123, shared secret header
   Compiler: FastAPI, root, without any keys
      v
      pdfLaTeX, user 10001, temporary files only
```

If either program stops, the container stops and Render starts a new one. In development the website runs separately on port 3000.

## Frontend limits
Static export has no server features: no server actions, route handlers, middleware or runtime rendering. Every private page loads its data from the backend after sign-in. Resume pages use a query parameter (`/editor?id=...`), because dynamic paths are not known at build time.

Routes: `/`, `/create-profile`, `/templates`, `/my-details`, `/editor`, `/ai-fill`, `/review`, `/history`.

## Repository layout

```
frontend/   src/app, src/screens, src/components, src/lib/api (backend client), e2e
backend/    app/api, app/core, app/models, app/repositories, app/services,
            app/latex_templates (classic, centered, banner), migrations, tests
compiler/   app, tests
scripts/    starts the services the tests need
design/     finished design, reference only
docs/
```

Request path: route, then service, then repository. Routes never touch collections; an automated test enforces it.

## Data model

See `DATABASE.md`. The exact rules are in `backend/migrations/`.

## Access rules

| Data | Read | Create, update, delete |
|---|---|---|
| users, profiles, sections, resumes, imported templates | Owner only | Owner only |
| Built-in templates | Any signed-in user | Nobody at runtime |
| ai_usage | Backend only | Backend only |

Repository functions require the verified user and add `owner_uid` to every query, including updates and deletes. Another user's item returns 404. A request without an explicit rule is denied.

## API (`/api/v1`, token required unless noted)

| Method and path | Purpose |
|---|---|
| `GET /health` (no prefix, no token) | Status, version, database check, and whether the compiler shares our secret |
| `POST /auth/sign-up`, `POST /auth/sign-in` (no token) | Email and password; returns a session token |
| `POST /auth/sign-out` | Ends this session |
| `GET /me` | Email, profile, AI actions left |
| `PUT /profile` | Create or update the profile |
| `GET /sections` | All sections |
| `PUT /sections/{kind}` | Save a manual edit |
| `POST /sections/sort` | Sort pasted text into pending versions |
| `POST /sections/{kind}/approve` | Use the pending version |
| `POST /sections/{kind}/discard` | Drop the pending version |
| `POST /sections/{kind}/restore` | Go back to an earlier version |
| `GET /sections/{kind}/file` | Download as `.md` |
| `GET /templates`, `GET /templates/{id}` | Built-in and own templates |
| `GET /templates/{id}/preview` | PDF with sample details |
| `POST /templates/import` | Rebuild from an image or PDF |
| `PATCH /templates/{id}`, `DELETE /templates/{id}` | Edit or remove an own template |
| `GET /resumes`, `POST /resumes` | List (paged), create from a template |
| `GET /resumes/{id}`, `PUT /resumes/{id}`, `DELETE /resumes/{id}` | Read, save LaTeX, delete |
| `POST /resumes/{id}/undo` | Bring back the text from before the last fill or repair |
| `PUT /resumes/{id}/sections` | Remember the chosen sections and order |
| `POST /resumes/{id}/sections/suggest` | AI suggests sections and order. Saves nothing |
| `POST /sections/objective/draft` | AI writes an objective from the other sections. Saves nothing |
| `POST /resumes/{id}/fill/check` | List missing details to ask about |
| `POST /resumes/{id}/fill` | Fill from chosen sections and answers |
| `POST /resumes/{id}/compile` | Return the PDF or errors with line numbers |
| `POST /resumes/{id}/repair` | AI repair, up to 3 attempts |
| `GET /resumes/{id}/review` | The last ATS review |
| `POST /resumes/{id}/review` | Three AI reviews and one of them together |
| `GET /versions` | Earlier versions, of one resume or all |
| `POST /versions/{id}/compile` | PDF of an earlier version |
| `POST /resumes/{id}/restore` | Bring back an earlier version |
| `GET /drafts/{key}`, `PUT /drafts/{key}` | Unfinished work: `profile`, `paste`, `fill:{id}`, `review:{id}` |
| `POST /resumes/{id}/ask` | AI help: an answer and, if wanted, a proposed change. Saves nothing |

Compiler: `GET /health`, and `POST /compile` with the shared secret.

Error format: `{"error": {"code": "ai_limit_reached", "message": "...", "fields": {}, "request_id": "..."}}`. No stack traces or database messages.

## Templates
A template is a LaTeX preamble that defines five commands: `\resumeheader`, `\section`, `\entry`, `\point` and `\items`. One piece of code writes the text using them. Changing the look means changing the preamble only, and AI import has to write only the preamble. This keeps every template to one column.

## Section files, order and margins
`frontend/src/lib/tex-files.ts` cuts the document at its `\section` lines into files and joins them again without changing a character. It also moves sections and reads and writes the margins. The backend always gets the whole document.

## ATS review
`services/reviewing.py` makes the PDF, reads its text as software would, measures it, hides contact details, and asks the three services at the same time. A service that fails is left out and named. Then one more answer (Groq, or NVIDIA) reviews the reviews. "Missing" words that are in the resume are removed by code.

## Saving
`useAutosave` sends text shortly after typing stops, keeps it in the browser until the server has it, and sends it when the connection returns. `useKept` does the same for unfinished work. The auto-save switch is remembered in each browser.

## Section text
Sections are Markdown in a fixed shape: `### Title | Detail | Date`, an optional `Link:` line, then `- ` points. Text in this shape is filled without AI. Other text is structured by AI first, then checked.

## AI
- One provider module with four jobs: sort, fill, repair, import. Output is JSON checked by Pydantic, except LaTeX for repair and import.
- User text is passed as clearly marked data. The model has no tools and cannot take actions.
- **Fact check:** numbers, dates, links, emails and capitalised names in the output are looked up in the user's text and answers. Unmatched items are flagged. Wording changes that keep all such items can still shift meaning, which is why the user reviews the text.
- **Sorting loss check:** pasted lines that land in no section are listed, so nothing disappears silently.
- **Repair** may not change the visible words; the server compares text before and after.
- **Import** takes PNG, JPG or PDF. A PDF's first page is turned into a picture in memory.
- First model to test: `nvidia/nemotron-3.5-super-vl-120b-a12b`. Alternatives for text: `z-ai/glm-5.3-flash`, `qwen/qwen4-35b-a3b`. None tested yet.
- AI failures caused by the provider do not count against the daily limit. An unusable answer does.

## Security
See `SECURITY.md` for sign-in, access, compiler isolation, uploads and limits.

## Environment variables

| Service | Variable | Secret |
|---|---|---|
| Frontend | `NEXT_PUBLIC_API_BASE_URL` | No. `same-origin` in the image. A build stops if it is missing or unsafe |
| Backend | `MONGODB_URI`, `GEMINI_API_KEY`, `COMPILER_SHARED_SECRET` | Yes |
| Backend | `APP_ENV`, `MONGODB_DB_NAME`, `CORS_ALLOWED_ORIGINS`, `COMPILER_URL`, `AI_TEXT_MODEL`, `AI_VISION_MODEL`, `AI_DAILY_LIMIT`, `ADDRESS_REQUESTS_PER_MINUTE`, `MIGRATE_ON_START`, `SITE_FOLDER` | No |
| Compiler | `COMPILER_SHARED_SECRET` | Yes |

## Checks and deployment
`.github/workflows/ci.yml` runs on every push: frontend, compiler (inside its real image), backend, browser tests at two sizes, and `security.yml`. On `main`, once all pass, it calls Render's deploy hook with the exact commit. `scripts/check-live.mjs` then waits for that version and checks the live site. `render.yaml` describes the service, and `Dockerfile` builds it. `frontend/scripts/finish-build.mjs` adds the content policy and compressed copies to each build. `scripts/test-image.sh` checks the finished image.

## Sleeping services
A free Render service sleeps after 15 idle minutes, and then even the first page waits for it to start. The app calls the backend's `/health` when it opens, which also checks that the compiler answers. Requests wait until it answers, for up to 2 minutes. After 3 seconds the interface says "Starting the server".

## Sign-in in the browser
After signing up or in, the backend gives the browser a session token, which `lib/api/account.ts` keeps in local storage and `http.ts` sends with each request. A session lasts 30 days. If the backend refuses it, the person goes back to the landing page and their unsaved text stays. Signing out in one tab signs out the others.

## Unsaved text
Every change is written to the browser first (`lib/drafts.ts`) and removed once the server has it. Text left by a closed tab comes back when that page opens. If the server's copy changed meanwhile, the person chooses "Keep mine" or "Use the other one". If a save reached the server but its answer was lost, it counts as saved.

## Capacity and growth
60 users with 7 sections and 10 resumes each should stay in the tens of megabytes. The first limits to be felt are likely compile speed at 0.1 CPU, sleeping services, and Groq's request limit. Paid Render and Atlas plans need configuration changes only.

## Testing
Backend: pytest against a real disposable MongoDB, with recorded or fake AI replies in CI and a separate manual run against the real AI services. Frontend: Vitest and Playwright at 1280 and 390 px, compared with `design/reference/`. Compiler: a set of good, broken and harmful files.
