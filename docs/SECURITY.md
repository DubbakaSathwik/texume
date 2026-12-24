# Security

## Sign-in
- Email and password. Passwords are stored only as Argon2id hashes, with OWASP's minimum settings.
- Passwords need 8 to 128 characters. A short list of the most common ones is refused.
- A session is a random 256-bit token that lasts 30 days. The database keeps only its SHA-256, so a copy of the database does not let anyone sign in. Signing out ends the session at once.
- `backend/app/core/auth.py` is the single place that checks requests. User IDs sent by the browser are never used. The MVP has no admin role.
- A wrong password and an unknown email give the same answer, and both check a hash.
- Password tries: 10 per email in 15 minutes, and 30 a minute per address.
- In production the app refuses to start with a `*` CORS origin, a short compiler secret or an `http` compiler address.

**Known limits, accepted for now:**
- **Emails are not verified,** because no email service is connected. Somebody can register an email that is not theirs.
- **There is no "forgot password".** The owner can give a person a new password with `scripts/set_password.py` (below). They cannot change it in the app yet.
- Signing up shows whether an email already has an account.
- Somebody who knows an email can block new sign-ins to it for 15 minutes with wrong tries. People already signed in are not affected.
- The token is in local storage, so harmful script on the site could read it. User text is never shown as HTML, and the content policy below blocks foreign scripts.

To set a new password, with `backend/.env` pointing at the right database, run this from `backend/`. It asks for the new password without showing it. Confirm first that the person really owns the email:

```bash
uv run python -m scripts.set_password name@example.com
```

## One user cannot reach another's data
Only `backend/app/repositories/` touches MongoDB, and an automated test enforces it. Every query there adds the signed-in user's ID. Another user's item returns 404, the same as a missing one. Database validators refuse documents with unknown fields.

## In the browser
- Unsaved resume text is kept in this browser's local storage, under the person's ID. Signing out removes it, and so does somebody else signing in. Anyone using the same browser profile while signed in can read it.
- Every page has a content policy: only this site's own scripts run, and the page can only contact this site and our backend. Styles may be inline, because the code editor needs that. A browser test injects a script and a foreign request, and both are blocked.
- Other sites cannot show Texume inside a frame.
- The frontend holds only one public setting, the backend's address.

## Untrusted LaTeX
The compiler is a separate program, started without any database or AI keys, inside the same container as the API. LaTeX runs:
- as a separate weak user (10001) with no privileges
- with an empty environment and in a folder deleted afterwards
- without shell commands, and with limits on CPU, time, memory, file size and processes

**Found and fixed in Phase 1:** the Phase 0 design relied on LaTeX's own file setting (`openin_any=p`). Tests showed that `\pdfobj` ignores it and can read any file its user can. A harmful document could have read the service's secret. Running LaTeX as a separate user closes this.

**What remains:** LaTeX can still read files that every user on that machine can read, such as `/etc/passwd` and installed TeX files. Nothing private is among them. The service itself runs as root inside its container so that it can switch users.

The compiler listens only inside the container and also checks a secret that is new at every start.

**Accepted when the services were combined:** the API, which holds the keys, now runs in the same container, as its own user (10002). `scripts/test-image.sh` checks on every push that LaTeX's user cannot read the other programs' environment or folders. Before, a separate container was one more wall: a flaw in Linux itself, or in the compiler program, which runs as root, could now reach the keys.

## Uploads
The type is decided from the file's first bytes: PNG, JPG or PDF, up to 8 MB. Files are opened in a short separate process with an empty environment and limits. They are never saved.

## AI
- The keys stay on the backend. User text is marked as data, and the model has no tools.
- Code checks AI output for names, numbers, dates and skills that are not in the user's text, and for lines that were lost. Both are shown to the user.
- **Limits of the check:** an invented lowercase word inside a bullet point, or a changed meaning that uses the same words, can pass. This is why the user approves the text.
- Uploaded templates go to Google Gemini, and resume text goes to Groq. NVIDIA is the backup for both. An ATS review sends the resume's text and the job description to all three, after name, email, phone and links are removed by pattern. Unusual formats may slip through, and school and employer names are sent. The app says so next to the paste button and on the landing page. This is a short notice, not a full privacy policy.

## Other protections
Other sites cannot call the API from a browser. Size limits on every request. Security headers. Error messages without internal details. Logs without user text, tokens or keys.

| Limit | Value |
|---|---|
| Requests per address | 300 a minute, set by `ADDRESS_REQUESTS_PER_MINUTE` (a coarse brake; the address can be forged) |
| Requests per user | 120 a minute |
| Password tries | 10 per email in 15 minutes, 30 a minute per address |
| Compiles per user | 20 a minute |
| AI actions per user | 6 a minute, 30 a day |

Limits per minute are held in memory, so they reset when the service restarts.

## Dependency check, 23 Dec 2026
`pip-audit`: compiler, none found. Backend, one accepted finding:

| Finding | Why accepted | Review |
|---|---|---|
| Pillow 13.0.0, CVE-2026-137940, no fix yet | A crash in `ImageMath` using a crafted TIFF. Texume does not use `ImageMath` or accept TIFF | Checked again on 23 Dec 2026, still no fix. The weekly scan checks everything else; look at this one monthly |

Pillow 12 had four further findings, so version 13 is used.

## Automatic checks
On every push and every Monday: CodeQL for Python, TypeScript and the workflows; known problems in packages; keys anywhere in the Git history. Any finding stops the deployment. Dependabot proposes updates, at least 7 days after their release.

Accepted after review:
- `.gitleaksignore`: one line in the compiler's tests that looks like a key but is a made-up password.
- `.github/code-scan-accepted.txt`: `js/xss-through-dom` in `templates.tsx`. The person's own picture is shown to them through an image tag, which cannot run code.

The first scan also led to three small changes: the new-password script no longer shows the password, an ID is cleaned before it is logged, and a text pattern was simplified. None of the three could be abused as far as we tested.

Workflows use pinned versions of outside actions and read-only access, except that CodeQL may write its results. Deploy hooks are GitHub secrets, used only by the deploy job on `main`.

## Not done yet
No outside person has tested the security. "Delete my data" is needed before opening to the public.
