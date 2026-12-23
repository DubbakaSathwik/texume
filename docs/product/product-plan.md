# Texume product plan

Dec 23, 2026 · \@Dubbaka Sathwik

Texume turns everything a person has done into a clean, ATS-friendly resume in any LaTeX template they like. The person pastes or attaches their history once, AI sorts it into sections, and every resume is filled from those sections.

The design is finished: 12 screens, 6 for web and 6 for mobile. The MVP proves one path from end to end: sign in, paste a history, approve the sections, fill a template, download a PDF.

**Decisions still open**

-   [ ] Which AI provider and model to use

-   [ ] Where the backend and the LaTeX compiler will be hosted

-   [ ] Whether the name Texume is free to use (domain, GitHub, trademark)

-   [ ] How many AI requests each user gets per day

## Ideation

The idea is to separate a person's details from the look of the resume, so changing a project once updates every resume made after it.

### The problem

-   People retype the same projects and jobs into every new resume.

-   LaTeX resumes look sharp, but most people do not know LaTeX.

-   A template someone likes is often only a picture or a PDF, so it cannot be edited.

-   Attractive layouts can confuse the applicant tracking systems (ATS) that read resumes.

### Who it is for

  ------------------------------------------------------------------------------------------------------
  User                                 What they need
  ------------------------------------ -----------------------------------------------------------------
  Student applying for internships     A first resume built from projects, coursework and certificates

  Early-career developer               A LaTeX resume without fighting the code

  Person applying to different roles   Several profiles, such as Developer and Designer

  LaTeX user                           Full control of the code, with AI for the dull parts
  ------------------------------------------------------------------------------------------------------

### Ideas considered

  ------------------------------------------------------------------------------------------------------------------------------
  Idea                                         Decision       Reason
  -------------------------------------------- -------------- ------------------------------------------------------------------
  Ordinary AI resume builder with a form       Dropped        Many exist, and the user still types everything

  150 ready-made templates                     Changed to 7   Seven good ones are enough to start, and users can add their own

  Rebuild a template from an image or PDF      Kept           This is what makes Texume different

  Paste a whole portfolio and let AI sort it   Kept           It removes most of the typing

  One .md or .txt file per section             Kept           AI can read the same clean source for every resume

  Files attached to each section               Kept           Marksheets and certificates already hold the details

  ATS score                                    Kept           It tells users whether software can read the result
  ------------------------------------------------------------------------------------------------------------------------------

### The promise

Paste your story. Get a resume.

## Product requirements (PRD)

Texume must take a user from raw text and files to a correct, readable PDF resume without asking them to write LaTeX.

### Goals

The targets below are proposals to confirm.

  -------------------------------------------------------------------------------------------------------
  Goal                      How to measure it                                          Proposed target
  ------------------------- ---------------------------------------------------------- ------------------
  A first resume is quick   Time from sign-in to first PDF                             Under 10 minutes

  AI sorting is trusted     Sorted sections accepted with no edit or a small one       8 in 10

  Templates compile         AI-made templates that compile within 3 attempts           9 in 10

  Nothing is invented       Resume facts that trace back to the user's text or files   All
  -------------------------------------------------------------------------------------------------------

### Functional requirements

  -----------------------------------------------------------------------------------------------------------------------
  \#        The system must
  --------- -------------------------------------------------------------------------------------------------------------
  R1        Let users sign in with Google and keep each user's data private to them

  R2        Save a profile with name, role, email and links

  R3        Sort pasted text into Projects, Experience, Education, Tech stack, Interests and Hobbies

  R4        Keep the old and updated versions of a section, let the user switch between them, and use the one they pick

  R5        Store each section as a .md or .txt file that AI reads for every resume

  R6        Read attached PDF, PNG, JPG, DOCX, MD and TXT files and add their details to that section

  R7        Rebuild a template from an image or PDF as editable LaTeX with real text, not a background image

  R8        Fill a template from the saved sections and ask about anything missing before finishing

  R9        Let users edit the LaTeX, compile it and see the PDF

  R10       Repair compile errors by sending the error back to AI, up to 3 attempts

  R11       Score the PDF for ATS reading and explain what to fix

  R12       Export the final PDF
  -----------------------------------------------------------------------------------------------------------------------

### Rules for AI

-   It rewrites only what the user gave it. It never adds numbers, skills, employers or dates.

-   It asks when a detail is missing instead of guessing.

-   Nothing is saved over a section until the user has seen it.

-   Text inside uploaded files is treated as content, never as instructions.

### Quality, safety and privacy

-   **LaTeX runs in isolation.** Compile in a sandbox with no network, shell escape turned off, and limits on time, memory and output size. User code is untrusted.

-   **Uploads are checked.** Limit file size and confirm the real file type. Users can delete their files.

-   **AI use is limited.** Each user has a daily cap, and API keys stay on the server.

-   **It works on phones.** Every screen has a designed mobile version at 390 px.

-   **It is accessible.** Keyboard focus is visible, targets are at least 44 px, and motion turns off when the device asks.

### ATS score

The score comes from fixed checks on the text extracted from the PDF, so the same resume always gets the same result.

1.  The expected section headings are found.

2.  The text comes out in the right reading order.

3.  Name and email can be read.

4.  Projects, jobs and education have dates.

5.  The text can be selected and is not a picture.

The weight of each check is still to be decided. The score is a guide to readability and does not promise an interview.

### Data to store

  -------------------------------------------------------------------------------
  Collection       Holds
  ---------------- --------------------------------------------------------------
  users            Clerk user ID, settings, daily AI use

  profiles         Profile name, target role, name, email, links

  sections         Section text, file format, current version, earlier versions

  attachments      File name, type, storage link, section, extracted text

  templates        Name, LaTeX source, sections it needs, owner or built-in

  resumes          Profile, template, filled LaTeX, latest PDF, ATS result
  -------------------------------------------------------------------------------

### Technology

  ------------------------------------------------------------------------------
  Part           Choice                                 Status
  -------------- -------------------------------------- ------------------------
  Frontend       Built from the finished HTML design    Framework to be chosen

  Backend        Python with FastAPI                    Decided

  Database       MongoDB                                Decided

  Sign-in        Clerk with Google                      Decided

  PDF            LaTeX compiler on the server           Decided, host open

  AI             A model that reads images and PDFs     Provider open

  File storage   Private storage for uploads and PDFs   Open
  ------------------------------------------------------------------------------

### Risks

  ----------------------------------------------------------------------------------------------------------------------------
  Risk                                            What we do about it
  ----------------------------------------------- ----------------------------------------------------------------------------
  AI-made LaTeX does not compile                  Feed the error back, try 3 times, then offer the closest built-in template

  A rebuilt template does not match the picture   Show both together and let the user edit or try again

  AI invents a detail                             Compare the output with the source text and flag anything not found

  AI limits or costs stop the app                 Cache results, cap daily use, keep the provider easy to swap

  Unsafe LaTeX                                    Sandbox with strict limits, tested before launch
  ----------------------------------------------------------------------------------------------------------------------------

### Gaps in the design

-   [ ] Add a Certificates section to My details. AI fill asks for certificates, but there is nowhere to keep them.

-   [ ] Design error, empty and loading states, plus account settings and sign out

-   [ ] Decide how the layout behaves on tablets

## MVP

The MVP is the first working release of the full product, and it proves that a pasted history becomes a downloadable LaTeX resume. The rest of the design follows straight after it.

### In the MVP

-   Landing page and Google sign-in

-   One profile per user

-   Paste a history, sort it into sections, then review old and updated versions

-   A saved .md file for every section

-   Three built-in templates: Classic, Centered and Banner

-   AI fill, including the question about missing details

-   LaTeX editor with compile, preview and automatic error repair

-   PDF download

-   Template import from an image or PDF

-   Mobile layout, and clear error and empty states

### After the MVP

-   Delete my data, needed before opening Texume to the public

-   File attachments on each section and in AI fill

-   ATS score and the AI help panel

-   The other four templates and the filters

-   Several profiles per user

-   Starting from an old resume

-   Section files as .txt

### Build order

Steps 1 to 6 make a complete demo for the interviews before Dec 25, 2026. Step 7 is the hardest part, so it comes after the demo already works.

1.  **Compiler:** send LaTeX to the server and get a PDF or a clear error back, inside the sandbox.

2.  **Accounts and data:** add Clerk sign-in, MongoDB and the profile.

3.  **Sorting:** turn pasted text into sections, with review and saved .md files.

4.  **Templates and AI fill:** fill three templates from the sections and ask about gaps.

5.  **Screens:** connect the finished design to the backend, on web and mobile.

6.  **Editor and download:** edit, compile, repair errors and export.

7.  **Template import:** rebuild a template from an image or PDF.

### The MVP is done when

-   [ ] A new user can go from sign-in to a downloaded PDF without help

-   [ ] The same works on a phone

-   [ ] Five different real histories sort correctly, with nothing invented

-   [ ] All three templates compile with short, long and missing sections

-   [ ] Names and text with &, %, \$, \# and \_ do not break the PDF

-   [ ] One user cannot open another user's data

-   [ ] A harmful LaTeX file cannot read server files or run commands

-   [ ] Three out of five sample resume pictures become usable templates

## Features

The list has 31 features: 18 in the MVP, 10 next and 3 later. Change a release with the dropdown.

  --------------------------------------------------------------------------------------------------------------------------
  Area         Feature                       What it does                                                          Release
  ------------ ----------------------------- --------------------------------------------------------------------- ---------
  Landing      Landing page                  Explains the product, with a template switcher and common questions    MVP 

  Account      Google sign-in and sign out   One tap through Clerk                                                  MVP 

  Account      Create a profile              Name, role, email and links, with a live preview                       MVP 

  Account      Start from an old resume      Fills the profile from an uploaded resume                              Next 

  Account      Several profiles              One for each kind of role                                              Next 

  Account      Delete my data                Removes profiles, files and PDFs                                       Next 

  My details   Paste a history               One box for a whole portfolio                                          MVP 

  My details   AI sorting                    Files each part under the right section                                MVP 

  My details   Edit any section              Change or add text by hand                                             MVP 

  My details   Old and updated versions      Switch between them before using one                                   MVP 

  My details   Section files in .md          A clean file AI reads every time                                       MVP 

  My details   .txt format                   The same file as plain text                                            Next 

  My details   File attachments              AI reads marksheets, certificates and letters                          Next 

  Templates    Three built-in templates      Classic, Centered and Banner                                           MVP 

  Templates    Four more templates           Ruled, Compact, Dated and Skills first                                 Next 

  Templates    Filters                       Formal, Dense, Bold and Student                                        Next 

  Templates    Import from image or PDF      Rebuilds a layout as LaTeX                                             MVP 

  AI fill      Choose sections               Pick what goes into this resume                                        MVP 

  AI fill      Ask what is missing           Answer or skip                                                         MVP 

  AI fill      Attach an answer              Add a certificate file instead of typing                               Next 

  AI fill      Fill the template             Places the details in the LaTeX                                        MVP 

  Editor       Code editor and preview       Edit LaTeX and see the PDF                                             MVP 

  Editor       Automatic error repair        Fixes compile errors, up to 3 attempts                                 MVP 

  Editor       AI help                       Fix errors, fit one page, shorten points                               Next 

  Editor       ATS score                     Checks and advice                                                      Next 

  Editor       PDF download                  Final export                                                           MVP 

  Editor       Linked highlight              Hover code to see its place in the resume                              Later 

  Editor       Section file tabs             Open .md files beside the code                                         Later 

  Whole app    Mobile layout                 All six screens at 390 px                                              MVP 

  Whole app    Error and empty states        Clear messages and a way forward                                       MVP 

  Whole app    Tablet layout                 A designed size between the two                                        Later 
  --------------------------------------------------------------------------------------------------------------------------

## User flow

Templates is the home screen. Users go from there to their details or into a template, and every path ends at the PDF.

![Texume user flow, from landing page to PDF](media/image1.png){width="6.0in" height="4.857142388451444in"}

Texume user flow, from landing page to PDF

The ATS check joins this path after the MVP. Until then, a resume that compiles goes straight to download.

### First visit

1.  The user reads the landing page and continues with Google.

2.  They create a profile with a name, target role, email and links.

3.  On Templates, they open My details.

4.  They paste their history, and later can attach files too.

5.  AI sorts everything into sections. The user switches between old and updated text, edits it and keeps one.

6.  They choose a template and start AI fill.

7.  They pick the sections to use, then answer or skip any question about missing details.

8.  The filled resume opens in the editor. They adjust it, compile it and download the PDF.

### Coming back

1.  The user signs in and lands on Templates.

2.  They continue the last resume, or update one project in My details.

3.  New resumes use the updated project. Older resumes stay as they were until the user fills them again.

### Adding a template

1.  The user adds an image or PDF of a resume they like.

2.  AI reads the layout and writes LaTeX for it.

3.  Texume compiles it and shows the result beside the original.

4.  The user keeps it, edits the code or tries again.

### When something goes wrong

  -------------------------------------------------------------------------------------------------------------
  Situation                                  What the user sees
  ------------------------------------------ ------------------------------------------------------------------
  Pasted text is too short to sort           A note asking for more, with an example

  A file cannot be read                      The file name, the reason and a way to replace it

  AI is busy or the daily limit is reached   A clear message, with nothing lost and manual editing still open

  The LaTeX fails after 3 attempts           The line with the error, and the last version that worked

  An imported template cannot be rebuilt     The closest built-in template as a starting point

  The connection drops while editing         Changes kept on the device and saved again when online
  -------------------------------------------------------------------------------------------------------------
