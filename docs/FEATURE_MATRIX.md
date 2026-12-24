# Feature matrix

All features are for signed-in users unless noted. Data access is "owner only" throughout. **Status:** F-01 to F-18 are built and joined, and tested together on the test services (Phase 3). AI steps (F-05, F-10, F-13, F-15) are untested with real AI.

| ID | Feature | Req | Screen | API | Data | Planned tests |
|---|---|---|---|---|---|---|
| F-01 | Landing page (visitor) | 013 | Landing | none | none | Links work; no claim about hidden features |
| F-02 | Sign up, sign in and out with email and password | 001 | Landing, Templates | `/auth/*`, `/me` | users, sessions | Wrong, repeated and expired tries refused; sign out clears data |
| F-03 | Create and edit profile | 002 | Create profile | `/profile` | profiles | Validation; one per user; live preview |
| F-04 | Paste a history | 003 | My details | `/sections/sort` | sections, ai_usage | Too short, too long, daily limit |
| F-05 | AI sorting | 003 | My details | `/sections/sort` | sections | Five sample histories; nothing invented or lost; embedded instructions ignored |
| F-06 | Old and updated versions | 004 | My details | approve, discard | sections | Old stays active until approved; double click safe |
| F-07 | Edit any section | 005 | My details | `PUT /sections/{kind}` | sections | Saves; stale revision gives 409 |
| F-08 | `.md` section files | 006 | My details | `/sections/{kind}/file` | sections | File matches the active text |
| F-09 | Three built-in templates | 007 | Templates | `/templates` | files | Short, long, missing and special-character content all compile |
| F-10 | Import a template | 012 | Templates | `/templates/import` | templates | Wrong type and size refused; 3 of 5 samples usable; fallback offered |
| F-11 | Choose and order sections, with AI advice | 008, owner | AI fill | `/sections`, `/sections/suggest`, `/fill/check` | sections, resumes | Unticked sections are absent; order is kept |
| F-11a | AI writes the objective | owner | AI fill | `/sections/objective/draft` | sections | Unknown names are flagged |
| F-12 | Ask what is missing | 008 | AI fill | `/fill/check` | sections | Skip leaves no empty heading |
| F-13 | Fill the template | 008 | AI fill | `/fill` | resumes | Facts trace to source; later section edits do not change it |
| F-14 | Code editor and preview | 009 | Editor | `PUT /resumes/{id}`, `/compile` | resumes | Edit, compile, error line shown |
| F-15 | Automatic error repair | 010 | Editor | `/repair` | resumes | At most 3 attempts; words unchanged; last good version kept |
| F-14a | AI help and changes | owner | Editor | `/ask` | resumes | Every change shown first, compiles, can be undone |
| F-14b | Full screen and print layout | owner | Editor | `/compile` | none stored | Whole pages, zoom, prints only the pages |
| F-14c | One file per section | owner | Editor | `PUT /resumes/{id}` | resumes | Same paper; errors name the file |
| F-14d | Move or remove sections, page margins | owner | Editor | `PUT /resumes/{id}` | resumes | Text unchanged; can be undone |
| F-19 | ATS score from three AIs and one final review | owner | ATS score | `/resumes/{id}/review` | reviews | Services judged apart; contact details not sent; failures named |
| F-20 | History for 30 days | owner | History | `/versions`, `/restore` | versions | Removed by MongoDB; restore can be undone |
| F-21 | Auto-save switch, unfinished work on every device | owner | All forms | `/drafts` | drafts | Offline, reload, second device |
| F-16 | Download PDF | 011 | Editor | `/compile` | none stored | File opens; text can be selected |
| F-17 | Mobile layout | 014 | All | none | none | Playwright at 390 px; no sideways scroll at 360 px |
| F-18 | Error and empty states | 015 | All | all | none | Offline, sleeping server, AI busy, not found |

"Continue the last resume" (REQ-016) is tested with F-14. Safety of LaTeX (NFR-001) is tested in the compiler's own suite.
