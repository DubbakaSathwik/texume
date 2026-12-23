# Project specification

Sources: `product/product-plan.md`, `../design/CLAUDE_CODE_HANDOFF.md`, and the owner's instructions. Selections are in `DECISIONS.md`.

## Overview
Texume keeps a person's history separate from the look of their resume. They paste it once, approve the sorted sections, and fill any LaTeX template from them.

**Users:** students applying for internships, early-career developers, people applying to different roles, LaTeX users.
**Roles:** visitor (landing page only) and signed-in user. The MVP has no admin role.
**Scale:** up to 60 active users.

## Functional requirements

| ID | Requirement | Class |
|---|---|---|
| REQ-001 | Sign up and sign in with email and password, and sign out; each user's data is private | Mandatory |
| REQ-002 | One profile: profile name, target role, full name, email, portfolio, GitHub | Mandatory |
| REQ-003 | Sort pasted text into Projects, Experience, Education, Tech stack, Certificates, Interests, Hobbies | Mandatory |
| REQ-004 | Keep old and updated versions; the old one stays active until "Use this version" is pressed | Mandatory |
| REQ-005 | Edit any section by hand | Mandatory |
| REQ-006 | Store each section as Markdown text, viewable as its `.md` file | Mandatory |
| REQ-007 | Built-in templates: Classic, Centered, Banner | Mandatory |
| REQ-008 | AI fill: choose sections, ask about anything missing (answer or skip), fill the template | Mandatory |
| REQ-009 | Edit LaTeX, compile it, preview the PDF | Mandatory |
| REQ-010 | Repair compile errors with AI, up to 3 attempts, keeping the last working version | Mandatory |
| REQ-011 | Download the PDF | Mandatory |
| REQ-012 | Rebuild a template from an image or PDF as editable LaTeX with real text, shown beside the original | Mandatory |
| REQ-013 | Landing page, advertising only features that exist | Mandatory |
| REQ-014 | Mobile layout for all screens | Mandatory |
| REQ-015 | Error, empty, loading, offline and "starting server" states | Mandatory |
| REQ-016 | Continue the last resume from Templates | Mandatory |

## Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-001 | Untrusted LaTeX cannot read server files, run commands, or exceed time, memory and output limits |
| NFR-002 | AI adds no numbers, skills, employers, names or dates that are not in the user's text; anything unmatched is flagged |
| NFR-003 | Text in pasted content and uploads is treated as content, never as instructions |
| NFR-004 | 30 AI actions per user per day by default; keys stay on the server |
| NFR-005 | Upload size limited and real file type checked |
| NFR-006 | Visible keyboard focus, 44 px targets, reduced motion respected |
| NFR-007 | No edit is lost when the connection drops |
| NFR-008 | Time from sign-in to first PDF under 10 minutes |
| NFR-009 | Names and text containing `& % $ # _ { } ~ ^ \` do not break the PDF |

## Business rules
- **BR-1** A resume is a snapshot. Editing a section does not change existing resumes until they are filled again.
- **BR-2** Nothing replaces a section's active text until the user approves it.
- **BR-3** If AI fails or the daily limit is reached, manual editing still works and nothing is lost.
- **BR-4** If template import fails, offer the closest built-in template.

## Main journeys
1. **First visit:** landing, sign-up, create profile, Templates, My details, paste, approve, choose template, AI fill, editor, download.
2. **Returning:** sign in, Templates, continue the last resume or update a section.
3. **Import:** add a picture or PDF, compare with the original, then keep, edit or retry.

## Out of scope for the MVP
Delete my data (needed before opening to the public), section attachments, attaching a certificate in AI fill, ATS score, AI help panel, four more templates, filters, several profiles, starting from an old resume, `.txt` files, linked highlight, section tabs in the editor, tablet design, dark mode. Their controls are hidden, not shown as disabled.

## Assumptions
- **A-1** Latin-script resumes only. Other scripts need a different LaTeX engine and fonts.
- **A-2** The original import picture stays in the browser for comparison and is not stored on the server.
- **A-3** A4 paper.
- **A-4** Certificates and the "Certifications" question in AI fill are the same section.

## Open questions
- **Q-1** Footer credit: the design says "Sahithi", the product plan is by Dubbaka Sathwik. The design wording stays until the owner decides.
- **Q-2** Do NVIDIA's terms allow a public launch on free access?
- **Q-3** Is the name Texume free to use?

## Acceptance criteria
The "MVP is done when" list in the product plan, plus every "Done when" line in `IMPLEMENTATION_PLAN.md`.
