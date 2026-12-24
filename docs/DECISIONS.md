# Decisions

"Owner" means the owner said it. "Proposed" means it was shown to the owner before Phase 0 and not objected to; the owner can still change it.

## Deployment selections

| # | Item | Selection | Basis |
|---|---|---|---|
| 1 | Backend host | A1 Render, free Docker service | Owner: "host it in render only" |
| 2 | Frontend host | B3 Render Static Site | Proposed, follows from Render only |
| 3 | Database | C1 MongoDB Atlas Free | Proposed (prompt default) |
| 4 | Sign-in | E1 email and password, without Firebase | Owner decision on 23 Dec 2026, replacing Google through Firebase (E2) |
| 5 | File uploads | D1 none stored | Proposed (prompt default) |
| 6 | Users | Up to 60 | Proposed (prompt default) |
| 7 | Repository | Public, `DubbakaSathwik/texume` | Owner created it |
| 8 | Deployment | F1 automatic from `main` after checks | Proposed (prompt default) |

## Technical decisions

| ID | Decision | Reason |
|---|---|---|
| D-01 | Stop after every phase with a handoff | Owner instruction |
| D-02 | NVIDIA API behind one provider module, model names in configuration | Owner chose NVIDIA. An older model tried during planning had been retired (HTTP 410), so names must be easy to change |
| D-03 | Separate compiler service holding no database or AI keys | It runs untrusted code |
| D-04 | Compiler is a public web service protected by a shared secret | Render's free services [cannot receive private network traffic](https://render.com/docs/free) |
| D-05 | pdfLaTeX from TeX Live | Compiled a sample in about 3 s at 0.1 CPU with about 40 MB of memory |
| D-06 | Built-in templates are filled by code from structured AI output; AI writes LaTeX only for repair and import | Fewer compile errors, easier fact checks |
| D-07 | PyMongo Async, not Motor | [Motor is deprecated](https://www.mongodb.com/docs/drivers/motor/) and MongoDB recommends the PyMongo Async API |
| D-08 | PDFs are not stored; they are compiled again when needed | The sample PDF is 82 KB, its source under 1 KB, and Atlas Free gives about 512 MB |
| D-09 | Import pictures are processed in memory and not saved | Fits D1 |
| D-10 | AI calls are ordinary requests whose result is saved before replying | No job queue needed at this scale; a dropped connection does not lose the result |
| D-11 | Rate limits held in memory | Only one backend instance; moves to MongoDB if there are ever more |
| D-12 | Editor uses CodeMirror | Works on phones, where the editor must also work |
| D-13 | Handoffs report on MongoDB and access rules in place of the prompt's Supabase, RLS and R2 headings | Those services are not in this stack |
| D-14 | Well-shaped section text is filled without AI | Faster, uses no daily action, cannot invent anything |
| D-15 | LaTeX runs as a separate system user | Tests showed that LaTeX's own file setting can be bypassed |
| D-16 | A template is a preamble defining five commands | One writer serves every template, including imported ones |
| D-17 | Compiler image on Ubuntu 24.04 | Same LaTeX version as the tests; Debian's package server was not reachable from the build machine |
| D-18 | A separate `texume` cloud environment for development | Keeps the NVIDIA key apart from the owner's other projects |
| D-19 | Phase 2 screens run on a sample backend in the browser, behind one interface | The screens can be judged before accounts exist; Phase 3 swaps it out |
| D-20 | Resume pages use `?id=` addresses | A static site cannot serve unknown paths |
| D-21 | PDF preview is drawn with PDF.js | Phone browsers do not show PDFs inside a page |
| D-22 | Added a dark red for errors, `#9a3b22` | The design has no error colour; contrast is 6.5 on the page colour and 5.6 on cream |
| D-23 | The landing page says AI is told to use only your text and that names, numbers and dates are checked | The design's "No" to "Will AI make things up?" promised more than can be guaranteed |
| D-24 | Browser tests use the real backend, compiler and MongoDB. Only NVIDIA is replaced, by prepared answers | The sample backend had hidden real differences |
| D-25 | Unsaved text is kept in the browser until saved, and removed on sign out | A closed tab or crash should not lose work |
| D-26 | When two tabs disagree, the person chooses | Nothing is overwritten silently |
| D-27 | The limit per network address is a setting | People on one campus network can share an address |
| D-28 | Accounts and sessions are kept in MongoDB, with Argon2id | Owner: "we will use only mongodb". No outside sign-in service to set up |
| D-29 | Session token sent in a header, not a cookie | The site and backend have different `onrender.com` addresses, and browsers increasingly block cookies between sites |
| D-30 | Migration `m0001` was changed instead of adding a second one | It has only ever run on throwaway databases |
| D-31 | GitHub triggers Render through deploy hooks; Render's own automatic deploy is off | Only a commit that passed every check goes live, and the exact commit is named |
| D-32 | The live API runs new migrations before it starts | Render's free plan has no separate step for them. A failed migration stops the new version |
| D-33 | The content policy is written into each page at build time | Every page has different inline scripts; each is allowed by its fingerprint instead of allowing all |
| D-34 | `/health` reports the version and whether the compiler shares our secret | The deploy step can prove what is live, and setup mistakes become visible |
| D-35 | The code scan stops the build when it finds anything | GitHub otherwise shows it as passed |
| D-36 | Services run in Singapore | A default. Change it in `render.yaml` before the first setup, because Render cannot move a service |
| D-37 | The footer credits Dubbaka Sathwik | Owner's choice. The files in `design/` keep the original wording |
| D-38 | One Render service instead of three | Owner: "Combine into one". One address, half the free hours. Accepted: the first page is slow after sleeping, and one less wall around the keys (`SECURITY.md`) |
| D-39 | The compiler stays its own program, with its own user and no keys | Keeps most of the protection that separate services gave |
| D-40 | LaTeX may use 250 MB instead of 400 MB, at low priority | It shares 512 MB and 0.1 CPU with the API |
| D-41 | A PDF with real text is imported from its layout (fonts, sizes, colours, places), not as a picture | Exact, about 10 seconds, and it does not depend on NVIDIA's picture service, which refused every picture on 24 Dec 2026. Images and scans still need it |
| D-42 | AI answers are streamed, and import runs without the model's "thinking" | With thinking, one import took more than 2 minutes and timed out |
| D-43 | Gemini reads uploaded pictures and PDFs, Groq does all text and LaTeX, and NVIDIA is the backup for both | Owner's choice. Gemini can see; NVIDIA refused every picture. Groq's plan allows 8,000 tokens a minute and 100 requests a day for everyone together, so long texts and busy times go to NVIDIA |
| D-44 | For import, the AI describes the design as values, and our code writes the LaTeX | Small models often wrote LaTeX that did not compile. Now every design does. Groq may then refine the result, which is kept only if it compiles and still prints every word |
| D-45 | A PDF is sent as a picture together with its exact fonts, sizes, colours and places. Colours are corrected to the ones in the file | The picture shows the design, and the file has the exact values. Replaces D-41 |
| D-46 | Imported templates may have a sidebar and a full-width band | Owner's example has both. The ready-made templates keep one column, because some ATS software mixes up two |
| D-47 | AI help offers small, exact changes that the person approves | Nothing changes unseen, the rest of the document stays as it was, and short answers fit Groq's limit |
| D-48 | Print draws the pages as 300 dpi pictures and uses the browser's print window | Works without a PDF viewer inside the page, so the content policy stays strict |
| D-49 | The person chooses the sections and their order. The template's order is only the first suggestion | Owner: the layout should not be fixed |
| D-50 | Eleven sections: Objective, Achievements, Activities and Languages are new | Usual for students and freshers |
| D-51 | Section files are a view in the editor. One LaTeX document is stored and compiled | Nothing can get out of step, and Download, Print, AI help and Undo work as before |
| D-52 | Moving a section, removing one or changing margins edits the document as text, and can be undone | The person's own edits in the code stay |
| D-53 | Margins are stored in the document's `geometry` line, 5 to 60 mm | No extra setting to keep in step with the code |
| D-54 | The ATS score asks Gemini, Groq and NVIDIA separately, without the backup rule | Owner wants three opinions. A backup would let one service answer twice |
| D-55 | The final score always lies between the lowest and highest of the three | An AI that reads reviews should not invent its own scale |
| D-56 | Name, email, phone and links are taken out before a review | They are not needed to judge a resume, and three companies receive the text |
| D-57 | Page count, contact details, columns and readable text are measured by code | These have right answers. AI only judges the rest |
| D-58 | 30 days applies to earlier versions, unfinished work and reviews. Resumes stay until the person deletes them | Owner asked for a 30-day history. Deleting whole resumes by age would lose work, which is the opposite of the request |
| D-59 | Typing within 10 minutes is one version; at most 60 versions for a resume and 400 for a person | Atlas Free holds about 512 MB |
| D-60 | Auto-save is a switch, on by default. Switched off, text still waits in the browser | Owner asked for a button. Nothing is lost either way |
| D-61 | Owner, 24 Dec 2026: Phases 6, 7 and 8 come in one pull request | Replaces the stop after each phase for these three only |

Superseded: D-41 by D-45. D-02 by D-43. D-31 now uses one deploy hook. Separate Render services. Firebase, Clerk, Vite and Google Cloud Run from the first plan.
