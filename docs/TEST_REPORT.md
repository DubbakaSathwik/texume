# Test report

## Phases 7 and 8: ATS score, history and auto-save, 24 Dec 2026
| Suite | Result |
|---|---|
| Backend, with real MongoDB and compiler | 323 passed, 27 more than Phase 6 |
| Browser, against the real combined image | 80 passed: 40 at computer size and 40 at phone size |
| Real AI: a student's resume with and without a job description, and a very long resume with a very long description | 3 of 3 runs got all three reviews and the final one, in about 11 seconds each |
| A second device, a reload, a lost connection, auto-save off | Nothing typed was lost |
| Migrations m0001 to m0003 on a new database, twice | Passed |

**Found and fixed on the way:** some advice told people to add skills they may not have. It now says "if you have used it", and the screen says to add only what is true.

One Phase 6 phone test failed once on GitHub: it read the preview before its words were drawn. The app was right and the test was not. It now waits, as does a similar test, and both passed in repeated runs.

GitHub's security check flagged a needless text pattern in the history code, which was removed. This came after the browser run above; the history, review and platform tests were run again on this computer, and GitHub runs everything on the final code.

**Not tested:** Safari, Firefox, real phones, screen readers, the migrations on the live Atlas database, and waiting 30 real days (the removal date and MongoDB's rule for it were checked).

## Phase 6: sections, 24 Dec 2026
| Suite | Result |
|---|---|
| Backend, with real MongoDB and compiler | 296 passed |
| Browser, against the real combined image | 68 passed: 34 at 1280 px, 34 at 390 px. AI answers are prepared ones |
| Website unit tests | 19 passed. Splitting and joining gives back exactly the same document, also with odd content |
| Real AI: 5 histories sorted with the new sections | 5 passed. The prizes were kept, and the hidden instruction was ignored |
| Real AI: advice and objective, for a student and an experienced person, 2 runs | All usable, no invented names or numbers. The first objectives praised too much ("extensive", "proven"), so the prompt was made stricter |
| Margins of 8, 18 and 30 mm on Banner and on a sidebar design | Compared by eye. The Banner name was cut off at 8 mm; fixed, with a test |

**Found and fixed on the way:** with one file, a compile error was announced twice to screen readers.

**Not tested:** Safari, Firefox, real phones, screen readers, and `m0002` on the live Atlas database.

## Phase 5: editor, 24 Dec 2026
| Suite | Result |
|---|---|
| Backend, with real MongoDB and compiler | 281 passed, 16 of them new for AI help |
| Browser, against the real combined image | 62 passed: 31 at 1280 px, 31 at 390 px. AI answers are prepared ones |
| Website unit tests | 12 passed |
| Real AI: question, move a section, recolour headings, add a job without details, explain and fix an error | 5 of 5 as wanted. For the job, it asked for details and changed nothing. Four took 1 to 3 seconds; one went to NVIDIA and took 39 |
| Print | The browser made exactly one page for a one-page resume, and nothing of the site. The same print styles gave 2 and 3 pages for 2 and 3 page samples |

**Not tested:** a real printer, Safari, Firefox, real phones.

## Gemini, Groq and sidebar templates, 24 Dec 2026
| Suite | Result |
|---|---|
| Real AI: 5 test designs, the owner's 2 PDFs, and one of them as an image | All rebuilt |
| Real AI: 5 histories sorted, last run | 4 passed. In the fifth, a prize was left out; the app lists it under "not placed" |
| Real AI: hidden instruction | Groq followed it once. After the prompt was made stricter, it was ignored in 3 of 3 runs |
| Real backup: Groq over its limit | NVIDIA took over, in about 30 seconds |
| 18 random designs, 6 long two-column resumes | All compile and print every word |
| Backend / browser | 262 / 56 passed |
| Real AI: 2 broken documents | Both repaired at the first try, in about 3 seconds |

**Not copied by import:** photos, icons, skill ratings and charts.

## Template import and first real-AI tests, 24 Dec 2026
| Suite | Result |
|---|---|
| Real NVIDIA AI: 5 histories sorted | 5 passed. Nothing invented, and a hidden instruction was not followed |
| Real NVIDIA AI: 5 resume PDFs rebuilt as templates | 5 passed, and compared by eye. A full-width band becomes a band between the margins |
| The owner's sample PDF | Rebuilt in about 10 seconds |
| Backend / browser | 224 / 56 passed |

**Not working:** import from images and scanned PDFs. NVIDIA answered every picture with "content safety screening is temporarily unavailable". The app now says that the AI cannot read pictures. **Not tested with real AI:** repair.

## One service instead of three, 23 Dec 2026
The browser tests now run against the real combined image, as Render would run it. NVIDIA is still replaced by prepared answers.

| Suite | Result |
|---|---|
| Browser tests, against the combined image | 56 passed |
| Backend | 218 passed, 10 real-AI tests not run |
| Compiler | 33 passed |
| Website unit tests | 11 passed |
| `scripts/test-image.sh` | Passed: production start, pages, LaTeX's user kept out, container stops when a program stops |

With 0.1 CPU and 512 MB, like Render's free plan: ready after 43 s, a PDF in 4 s, 116 MB of memory in use. Two documents made to use up memory were stopped, and `/health` kept answering within 0.2 s.

## Phase 4: checks on GitHub, 23 Dec 2026
Every push now runs all of this on GitHub. Real services, except NVIDIA, which is replaced by prepared answers.

| Suite | Result |
|---|---|
| Backend | 208 passed, 10 real-AI tests not run |
| Compiler, inside its real image | 33 passed |
| Browser tests | 56 passed: 28 at 1280 px, 28 at 390 px |
| Website unit tests | 11 passed |
| Types, lint, formatting, builds, packages, secrets, code scan | Clean, apart from the findings accepted in `SECURITY.md` |

New: the content policy blocks foreign scripts and requests, and never blocks the site itself; the API prepares an empty database; `/health` notices a wrong compiler secret; backup and restore; the live-site check against a local copy.

**Not tested:** real AI, Render, Atlas, the deploy job, Safari, Firefox, real phones, screen readers, and many users at once.

## Phase 3: everything together, 23 Dec 2026
Built site in Chromium, with the real backend, compiler and MongoDB 8.0. **Only NVIDIA was replaced, by a small server with prepared answers** (`frontend/e2e/fake-ai.mjs`). It shows that the parts are joined, not how good the AI is.

| Suite | Result |
|---|---|
| Browser tests | 54 passed: 27 at 1280 px, 27 at 390 px |
| Frontend unit tests | 11 passed |
| Backend | 204 passed, 10 real-AI tests not run |
| Types, lint, formatting, static build, `npm audit` | No problems |
| Compiler | Unchanged since Phase 1, so its 31 tests were not run again |

- **Journeys:** a new account to a downloaded PDF that contains the typed details; one question and skipping it; approve, compare and restore versions; compile error, AI fix, last working PDF; add, compare and remove a template; delete a resume; edit profile; sign out.
- **Problems:** failed sign-up, wrong password, an email that is taken, a second device; failed load, sort and save; offline and back; two tabs, with both choices; text typed before a crash; a save whose answer got lost; a session that ended; sleeping server and compiler; a second person on the same computer; missing pages.
- **Layout:** no sideways scrolling on six screens at five widths from 360 to 1440 px.
- **Accessibility:** axe WCAG 2.2 A and AA rules on eight views, plus keyboard checks. One rule result for the code area was reviewed and set aside, because its text takes focus and scrolls it.
- **Accounts:** passwords and tokens stored only as hashes and absent from logs; taken emails, also with four sign-ups at once; guessing stopped; expired and ended sessions refused; the owner's new-password script.
- **Development mode, checked by hand once:** sign-in to a compiled resume with `npm run dev`.

**Not tested:** real AI, Render, Atlas, Safari, Firefox, real phones, screen readers, and many users at once.

## Run the browser tests
From the repository root:

```bash
docker build -t texume . && scripts/test-services.sh start
```

```bash
cd frontend && npm ci && npm run check && npm test && npm run e2e
```

Phase 2 ran 38 of these browser tests on a sample backend, which has since been removed.

## Phase 1: backend and compiler

Phase 1, 23 Dec 2026, on the build machine (Ubuntu 24.04, Python 3.13).

| Suite | Result |
|---|---|
| Backend | 191 passed, 10 real-AI tests not run |
| Compiler | 31 passed |
| Backend coverage | 94% (measured just before the final Pillow update) |
| Ruff and mypy (strict), both services | No problems |

Phase 1 used Firebase for sign-in, which has since been replaced. Used for real: MongoDB 8.0, the Firebase emulator, and the compiler image. **AI replies were written by hand in the tests.**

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
| Password check (added in Phase 3) | About 0.3 s |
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
- **Real AI** was not tested in Phase 4. See the section at the top for later results.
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

The compiler tests run inside its image, which `test-services.sh` builds:

```bash
scripts/test-compiler.sh
```

Real-AI tests, from `backend/`, with a key in the environment:

```bash
uv run pytest -m real_ai -s
```
