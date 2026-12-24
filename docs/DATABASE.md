# Database

MongoDB. Collections, rules and indexes are created by `backend/migrations/`, which is the exact definition.

| Collection | Holds | Unique rule |
|---|---|---|
| `users` | Email in lower case, and the Argon2id hash of the password | One per email |
| `sessions` | SHA-256 of each session token; removed after 30 days | `_id` |
| `profiles` | Name, role, email, links | One per user |
| `sections` | `active`, `pending` and `history` text | One per user, profile and kind |
| `templates` | Imported templates | |
| `resumes` | LaTeX, last working LaTeX, previous LaTeX, flags, and `plan`: the chosen sections and their order | |
| `ai_usage` | AI actions per day; removed after about 3 days | One per user and day |
| `schema_migrations` | Migrations already run | `_id` |

## How sections work
- `active` is the text in use. `pending` is a sorted result waiting for approval.
- Approving makes `pending` active and moves the old text to `history` (last 10), in one step.
- Typing changes `active` in place and makes no history entry.
- `revision` goes up on every change. Saving with an old revision returns 409.

## How resumes work
Each resume holds its own copy of the template and content, so later changes elsewhere do not affect it. `previous_tex` allows one undo after a fill, a repair, an applied AI change, or a change of sections or margins. Saving `plan` does not change the document or its revision.

## Migrations
Run from `backend/`. Look first, then run:

```bash
uv run python -m migrations.run --dry-run
```

```bash
uv run python -m migrations.run
```

Running again is harmless. On the live site (`MIGRATE_ON_START=true`), new migrations run before the API starts. Locally, run them by hand. Add new ones as `m0002_...py`; do not edit old ones once they have run in production.

`m0002_more_sections` allows the new sections and `plan`. It changes rules only, not data. An older version of the app cannot read sections of the new kinds, so do not go back to one after people have used them.

## Backups
Atlas Free has no automatic backups. See "Back up" in [DEPLOYMENT.md](DEPLOYMENT.md).

## Size
Limits: 50 resumes and 20 templates per user, 100,000 characters of LaTeX, 20,000 per section. The heaviest possible user would hold about 25 MB, but normal use is far smaller. Atlas Free gives about 512 MB.
