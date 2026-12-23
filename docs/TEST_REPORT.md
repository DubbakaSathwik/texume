# Test report

Phase 1, 23 Dec 2026, on the build machine (Ubuntu 24.04, Python 3.13).

| Suite | Result |
|---|---|
| Backend | 191 passed, 10 real-AI tests not run |
| Compiler | 31 passed |
| Backend coverage | 94% (measured just before the final Pillow update) |
| Ruff and mypy (strict), both services | No problems |

Used for real: MongoDB 8.0, the Firebase emulator, and the compiler image. **AI replies were written by hand in the tests.**

## What was tested
- **Access:** all 25 private addresses refuse a missing token. Forged, expired, wrongly signed, wrong-project and revoked tokens are refused. One user tried 13 ways to reach another's data and got 404 each time, with the data unchanged.
- **Sections:** approve, discard, restore, two tabs, five approvals at once, the daily limit under simultaneous requests.
- **AI handling:** messy, invalid and failed replies; invented and lost details flagged; instructions in pasted text wrapped as data.
- **Templates:** all three with empty, partial, three-section long, and special-character content.
- **Resumes:** fill, questions, skip, edit, compile, error line, last working version, undo, repair with 3 attempts.
- **Import:** PNG, JPG and PDF accepted; wrong, broken, oversized and booby-trapped files refused.
- **Harmful LaTeX:** seven ways of reading files, four of running commands or writing outside, endless loops, memory and disk bombs.

## Under Render's free limits
Both images ran with 0.1 CPU and 512 MB each:

| Check | Result |
|---|---|
| Backend start | About 22 s |
| Compiler start | About 10 s |
| Compile | 2.9 to 3.0 s |
| Preparing a 4 MB picture | 4.3 s |
| Idle memory, after use | Backend 72 MB, compiler 39 MB |
| Reading the service's secret through LaTeX | Failed, as it should |

This imitates Render. It is not Render: waking a sleeping service there adds time.

## Problems found by testing, and fixed
1. LaTeX could read private files through `\pdfobj` (see `SECURITY.md`).
2. Every compile ran LaTeX twice for no benefit. Time under limits fell from 6.5 s to 3 s.
3. Production could start without the Firebase service account and then fail on every request.
4. Oversized streamed uploads gave the wrong error.
5. Pillow 12 had known vulnerabilities.

## Not tested
- **Real AI, for all four jobs.** No key was available. The product goals that depend on it are unproven: 5 histories sorted with nothing invented, and 3 of 5 pictures becoming usable templates.
- Real Google accounts and a real Firebase project
- MongoDB Atlas and Render
- Many users at once

## Run them
From the repository root:

```bash
scripts/test-services.sh start
```

```bash
cd backend && uv sync && uv run pytest
```

The compiler tests need Linux, root and TeX Live:

```bash
cd compiler && uv sync && uv run pytest
```

Real-AI tests, from `backend/`, with a key in the environment:

```bash
uv run pytest -m real_ai -s
```
