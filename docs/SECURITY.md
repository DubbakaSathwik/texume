# Security

## Sign-in
- Google only, through Firebase. `backend/app/core/auth.py` is the single place that checks tokens: signature, expiry, project and issuer.
- Deleting something also checks whether the token was revoked.
- User IDs and roles sent by the browser are never used. The MVP has no admin role.
- In production the app refuses to start with the Firebase emulator on, a `*` CORS origin, no service account, a short compiler secret or an `http` compiler address.

## One user cannot reach another's data
Only `backend/app/repositories/` touches MongoDB, and an automated test enforces it. Every query there adds the verified user's ID. Another user's item returns 404, the same as a missing one. Database validators refuse documents with unknown fields.

## In the browser
- Unsaved resume text is kept in this browser's local storage, under the person's ID. Signing out removes it, and so does somebody else signing in. Anyone using the same browser profile while signed in can read it.
- The pretend sign-in used for local work cannot be built into a site that uses a public backend.
- The frontend holds only public settings.

## Untrusted LaTeX
The compiler is a separate service with no database, Firebase or AI keys. LaTeX runs:
- as a separate weak user (10001) with no privileges
- with an empty environment and in a folder deleted afterwards
- without shell commands, and with limits on CPU, time, memory, file size and processes

**Found and fixed in Phase 1:** the Phase 0 design relied on LaTeX's own file setting (`openin_any=p`). Tests showed that `\pdfobj` ignores it and can read any file its user can. A harmful document could have read the service's secret. Running LaTeX as a separate user closes this.

**What remains:** LaTeX can still read files that every user on that machine can read, such as `/etc/passwd` and installed TeX files. Nothing private is among them. The service itself runs as root inside its container so that it can switch users.

On Render's free plan the compiler has a public address. It checks the shared secret before reading a request.

## Uploads
The type is decided from the file's first bytes: PNG, JPG or PDF, up to 8 MB. Files are opened in a short separate process with an empty environment and limits. They are never saved.

## AI
- The key stays on the backend. User text is marked as data, and the model has no tools.
- Code checks AI output for names, numbers, dates and skills that are not in the user's text, and for lines that were lost. Both are shown to the user.
- **Limits of the check:** an invented lowercase word inside a bullet point, or a changed meaning that uses the same words, can pass. This is why the user approves the text.
- Resume text is sent to NVIDIA. The app needs a privacy note before launch.

## Other protections
CORS limited to the site. Size limits on every request. Security headers. Error messages without internal details. Logs without user text, tokens or keys.

| Limit | Value |
|---|---|
| Requests per address | 300 a minute, set by `ADDRESS_REQUESTS_PER_MINUTE` (a coarse brake; the address can be forged) |
| Requests per user | 120 a minute |
| Compiles per user | 20 a minute |
| AI actions per user | 6 a minute, 30 a day |

Limits per minute are held in memory, so they reset when the service restarts.

## Dependency check, 23 Dec 2026
`pip-audit`: compiler, none found. Backend, one accepted finding:

| Finding | Why accepted | Review |
|---|---|---|
| Pillow 13.0.0, CVE-2026-137940, no fix yet | A crash in `ImageMath` using a crafted TIFF. Texume does not use `ImageMath` or accept TIFF | When Phase 4 starts |

Pillow 12 had four further findings, so version 13 is used.

## Not done yet
Code scanning, secret scanning and scheduled checks (Phase 4). No outside person has tested the security. "Delete my data" is needed before opening to the public.
