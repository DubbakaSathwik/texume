# Architecture

```
Browser: static Next.js app (Render Static Site)
   |-- Firebase Auth       Google sign-in, returns an ID token
   v  Authorization: Bearer <ID token>
Backend: FastAPI (Render, Docker)
   |-- Firebase            verify token
   |-- MongoDB Atlas       all saved data
   |-- NVIDIA API          sort, fill, repair, import
   v  shared secret header
Compiler: FastAPI + pdfLaTeX (Render, Docker)
      no database, Firebase or AI keys; temporary files only
```

## Frontend limits
Static export has no server features: no server actions, route handlers, middleware or runtime rendering. Every private page loads its data from the backend after sign-in. Resume pages use a query parameter (`/editor?id=...`), because dynamic paths are not known at build time.

Routes: `/`, `/create-profile`, `/templates`, `/my-details`, `/editor`, `/ai-fill`.

## Repository layout

```
frontend/   src/app, src/components, src/lib/api, src/lib/firebase, src/styles
backend/    app/api, app/core, app/models, app/repositories, app/services, migrations, tests
compiler/   app, tests
templates/  classic, centered, banner (LaTeX with placeholders, plus metadata)
design/     finished design, reference only
docs/
```

Request path: route, then service, then repository. Routes never touch collections; an automated test enforces it.

## Data model

Every document has `created_at` and `updated_at`. Every user-owned document has `owner_uid`, the Firebase UID.

| Collection | Main fields | Indexes |
|---|---|---|
| `users` | `_id` = Firebase UID, email, display name | none beyond `_id` |
| `profiles` | owner_uid, profile_name, target_role, full_name, email, portfolio_url, github_url | unique `owner_uid` (one profile in the MVP) |
| `sections` | owner_uid, profile_id, kind, active, pending, history, revision | unique `profile_id + kind`; `owner_uid` |
| `templates` | owner_uid, name, tex, sections, source ("import") | `owner_uid + created_at` |
| `resumes` | owner_uid, profile_id, template_ref, content, tex, last_good_tex, compile_status, flags, revision | `owner_uid + updated_at` |
| `ai_usage` | owner_uid, day (UTC), count, expires_at | unique `owner_uid + day`; TTL on `expires_at` |
| `schema_migrations` | `_id` = migration name, applied_at | none beyond `_id` |

- `sections.active` and `sections.pending` hold Markdown text, source and version number. Approving moves `pending` to `active` and the old text to `history` (last 10 kept) in one atomic update.
- `kind` is one of: projects, experience, education, tech_stack, certificates, interests, hobbies.
- `resumes.content` is the structured data used to fill the template. It is a copy, so later section edits do not change it (BR-1).
- Built-in templates are files in the repository, not database rows.
- `revision` detects two tabs editing the same item. A stale save returns 409, and the user chooses which text to keep.
- Size caps: section 20,000 characters, pasted history 40,000, LaTeX 100,000.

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
| `GET /health` (no prefix, no token) | Status and database check |
| `GET /me` | User, profile, AI actions left; creates the user record on first call |
| `PUT /profile` | Create or update the profile |
| `GET /sections` | All sections |
| `PUT /sections/{kind}` | Save a manual edit |
| `POST /sections/sort` | Sort pasted text into pending versions |
| `POST /sections/{kind}/approve` | Use the pending version |
| `POST /sections/{kind}/discard` | Drop the pending version |
| `GET /sections/{kind}/file` | Download as `.md` |
| `GET /templates` | Built-in and own templates |
| `POST /templates/import` | Rebuild from an image or PDF |
| `PATCH /templates/{id}`, `DELETE /templates/{id}` | Edit or remove an own template |
| `GET /resumes`, `POST /resumes` | List (paged), create from a template |
| `GET /resumes/{id}`, `PUT /resumes/{id}`, `DELETE /resumes/{id}` | Read, save LaTeX, delete |
| `POST /resumes/{id}/fill/check` | List missing details to ask about |
| `POST /resumes/{id}/fill` | Fill from chosen sections and answers |
| `POST /resumes/{id}/compile` | Return the PDF or errors with line numbers |
| `POST /resumes/{id}/repair` | AI repair, up to 3 attempts |

Compiler: `GET /health`, and `POST /compile` with the shared secret.

Error format: `{"error": {"code": "ai_limit_reached", "message": "...", "fields": {}, "request_id": "..."}}`. No stack traces or database messages.

## AI
- One provider module with four jobs: sort, fill, repair, import. Output is JSON checked by Pydantic, except LaTeX for repair and import.
- User text is passed as clearly marked data. The model has no tools and cannot take actions.
- **Fact check:** numbers, dates, links, emails and capitalised names in the output are looked up in the user's text and answers. Unmatched items are flagged. Wording changes that keep all such items can still shift meaning, which is why the user reviews the text.
- **Sorting loss check:** pasted lines that land in no section are listed, so nothing disappears silently.
- **Repair** may not change the visible words; the server compares text before and after.
- **Import** takes PNG, JPG or PDF. A PDF's first page is turned into a picture in memory.
- First model to test: `nvidia/nemotron-3.5-super-vl-120b-a12b`. Alternatives for text: `z-ai/glm-5.3-flash`, `qwen/qwen4-35b-a3b`. None tested yet.
- Failed AI calls caused by the provider do not count against the daily limit.

## Compiler safety
Non-root user, a fresh temporary folder per compile deleted afterwards, an empty environment for the LaTeX process, `-no-shell-escape`, `openin_any=p`, `openout_any=p`, time and memory and file-size limits, input size cap, one compile at a time with a short queue and a "busy" reply when it is full.

A Phase 0 trial blocked an absolute path, `/proc/self/environ`, a parent-folder read, a write outside the folder and a shell command, and stopped an endless loop. That was a trial, not the finished service.

## Security basics
CORS limited to the site's address and localhost, no wildcard. General, write and AI rate limits. 1 MB request limit, 8 MB for import. File type checked from the file's bytes. Section and LaTeX text is never rendered as raw HTML. API docs off in production. Logs carry a request ID and no user text, tokens or keys.

## Environment variables

| Service | Variable | Secret |
|---|---|---|
| Frontend | `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_FIREBASE_*` | No, public by design |
| Backend | `MONGODB_URI`, `NVIDIA_API_KEY`, `COMPILER_SHARED_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON` | Yes |
| Backend | `APP_ENV`, `MONGODB_DB_NAME`, `FIREBASE_PROJECT_ID`, `CORS_ALLOWED_ORIGINS`, `COMPILER_URL`, `AI_TEXT_MODEL`, `AI_VISION_MODEL`, `AI_DAILY_LIMIT` | No |
| Compiler | `COMPILER_SHARED_SECRET` | Yes |

## Sleeping services
Free Render services sleep after 15 idle minutes. The app calls the backend's `/health` when it opens, and the backend wakes the compiler. The interface shows "Starting server" and retries with growing delays.

## Capacity and growth
60 users with 7 sections and 10 resumes each should stay in the tens of megabytes. The first limits to be felt are likely compile speed at 0.1 CPU, sleeping services, and NVIDIA's request limit. Paid Render and Atlas plans need configuration changes only.

## Testing
Backend: pytest against a real disposable MongoDB and the Firebase Auth emulator, with recorded or fake AI replies in CI and a separate manual run against the real NVIDIA API. Frontend: Vitest and Playwright at 1280 and 390 px, compared with `design/reference/`. Compiler: a set of good, broken and harmful files.
