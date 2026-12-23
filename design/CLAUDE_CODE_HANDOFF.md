# Texume: handoff for Claude Code

This folder is the final design of Texume, an AI resume builder, and the single source of truth. Earlier versions are not included. Open `index.html` in a browser to reach every screen. It works offline with no build step.

Product idea: paste or attach everything you have done, AI sorts it into sections, and any LaTeX template is filled from those sections and exported as a PDF.

## 1. How to use this package

1. Open each screen in `web/` and `mobile/` and click through it.
2. Use `css/tokens.css` for colour, type, easing and the sheet shadow. Every screen reads from it.
3. Rebuild the markup in your framework. Each screen's markup is inside `<template id="screen">`, and its state and behaviour are in `js/screens/`.
4. Compare your build with the pictures in `reference/`.

`js/runtime.js` and `js/vendor/preact.min.js` only run the prototype. Do not carry `runtime.js` into production.

## 2. Project structure

```
index.html                 Overview page, not part of the design
web/                       6 web screens, designed at 1280 px wide
mobile/                    6 mobile screens, designed at 390 x 844
css/tokens.css             Design tokens
css/fonts.css              @font-face rules for the local fonts
css/base.css               Hover, focus and all animations, shared by every screen
css/landing-web.css        Start positions for the hero animation, web
css/landing-mobile.css     Start positions for the hero animation, mobile
js/screens/                One logic file per screen, shared by web and mobile
js/runtime.js              Small template renderer for the prototype
js/vendor/                 Preact 11.3.0 (MIT)
fonts/                     8 WOFF2 files and their OFL licences
assets/icons/              Every icon and SVG illustration
assets/logo/               Wordmark in ink and cream
design-system/             tokens.json and components.html
reference/                 Pictures of every screen and state
```

Layout values are inline on each element, as in the source design. Shared behaviour is in `base.css`.

## 3. Screens

| # | Screen | Web file | Web frame | Mobile file | Mobile frame |
|---|---|---|---|---|---|
| 1 | Landing | `web/01-landing.html` | 1280 x 4685, scrolls | `mobile/01-landing.html` | 390 x 6410, scrolls |
| 2 | Create profile | `web/02-create-profile.html` | 1280 x 840 | `mobile/02-create-profile.html` | 390 x 844 |
| 3 | Templates (home) | `web/03-templates.html` | 1280 x 1290 | `mobile/03-templates.html` | 390 x 844, list scrolls |
| 4 | My details | `web/04-my-details.html` | 1280 x 940 | `mobile/04-my-details.html` | 390 x 844, list scrolls |
| 5 | Editor | `web/05-editor.html` | 1280 x 850 | `mobile/05-editor.html` | 390 x 844 |
| 6 | AI fill | `web/06-ai-fill.html` | 1280 x 840 | `mobile/06-ai-fill.html` | 390 x 844 |

Frame heights are artboard heights. In production, let web screens fill the window height and mobile screens fill the device height.

**Flow:** Landing > Create profile > Templates. From Templates, open My details or a template in the Editor. From the Editor, open AI fill, which returns to the Editor.

### Landing sections, top to bottom

1. Header: wordmark, four section links (web only), Sign in with Google
2. Hero: headline, text, two actions, file types, and a resume that assembles itself with three floating files and crop marks
3. Moving strip of section names
4. Three steps: paste, template, check and download
5. Template switcher: six templates restyle one resume
6. Section files: file list, .md or .txt switch, attached source
7. Dark section: code sample and AI question sample
8. Five questions, first one open
9. Gold closing section and footer, with the builder credit

## 4. Screen sizes and breakpoints

There are **two designed sizes**: web at 1280 px and mobile at 390 x 844 px. They are separate layouts, not one stretched layout, so both are kept in full.

**There are no width media queries and no tablet design.** The web screens reflow by flex wrapping. The widths below were measured in Chromium in 10 px steps.

| Web screen | Reflow while narrowing |
|---|---|
| Landing | Hero stacks at 1150. Template switcher stacks at 1120. Dark section stacks at 1090. Questions stack at 1080. Steps go to 2 columns at 1040 and 1 at 710. Section files heading stacks at 1030 and its panel at 850. Footer stacks at 860. Header overflows from 590 and the hero from 570. |
| Create profile | Form above preview at 950 |
| Templates | "Pick up" card and heading row stack at 1000. The grid stays at 4 columns, so it is too tight on phones. |
| My details | Drawer stays 600 px wide, and full width below 600 |
| Editor | Code above preview at 950. Toolbar takes 2 rows at 700. |
| AI fill | Steps above preview at 950 |

Mobile screens are a fixed 390 px wide. At 360 px they scroll sideways, and on wider phones they do not stretch.

**Suggested, not designed:** use the mobile layout below 600 px and the web layout from 600 px up, and make the mobile layout fluid from 360 to 599 px. Confirm this with the designer.

### What differs between web and mobile

| Screen | Web | Mobile |
|---|---|---|
| All | Page padding 56 px, wordmark 34 px | Page padding 24 px, wordmark 28 px |
| Landing | Header has section links. Headline 74 px beside a 380 px resume. Files float at its sides. | No header links, they are in the footer. Headline 43 px above a 280 px resume. Files sit at its top and bottom corners. All sections are one column. |
| Create profile | 6 fields in 2 columns. Full resume preview on the right. Wordmark, subtitle and helper notes. | 4 fields in 1 column (no Portfolio or GitHub). Cropped preview on top. No wordmark, subtitle or helper notes. Full-width button. |
| Templates | 4 columns. "Your section files" links. Subtitle. "Edit" appears on hover. My details is in the header. | 2 columns. No file links, subtitle or "Edit" label. Filters scroll sideways. Fixed bottom bar with My details and Add template. Shorter thumbnails. |
| My details | 600 px drawer from the right over a dimmed Templates screen | Full screen, slides up |
| Editor | Code and preview side by side. Actions in the header. Panels are popovers. Status bar with the current section and page size. | Code and Preview tabs. Actions in a bottom bar. Panels are bottom sheets. Download PDF is under the preview. No status bar. |
| AI fill | Steps left, preview right, with the line "Classic asks for these sections." | Steps above preview, without that line |

## 5. Design system

`css/tokens.css` is what the screens use. `design-system/tokens.json` holds the same colours and fonts plus radii and shadows. `design-system/components.html` shows samples.

### Colour

The five palette colours chosen for the project are umber, gold, cream, mauve and taupe. The rest are supporting tones.

| Token | Value | Use |
|---|---|---|
| `--ink` | `#2B251E` | Main text, dark buttons, editor tab bar |
| `--umber` | `#4B4237` | Palette colour. Dark sections, code panel, dark buttons, selected filters |
| `--gold` | `#D5A021` | Palette colour. Main actions, AI moments, progress |
| `--cream` | `#EDE7D9` | Palette colour. Landing ground, quiet buttons, preview panels |
| `--mauve` | `#A49694` | Palette colour. Dashed outlines, chip borders, avatar |
| `--taupe` | `#736B60` | Palette colour. Small icons and thumbnail headings. Not for small text on cream (4.3:1) |
| `--muted` | `#5F574C` | Secondary text, code row highlight |
| `--ground` | `#FBF8F1` | App background, text on dark |
| `--paper` | `#FFFDF8` | Resume sheets, inputs, selected segments |
| `--hairline` | `#DDD5C5` | Dividers, input borders, progress tracks |
| `--highlight` | `#F6E7BD` | Resume section highlighted from code |
| `--code-command` | `#EFC65F` | LaTeX commands, file icons on dark |
| `--code-number` | `#C4B9B7` | Code line numbers |
| `--warning` | `#B07F0C` | ATS warning icon |
| `--sheet-line` | `#DCD4C6` | Thumbnail text lines |
| `--ghost-line` | `#E6DFD1` | Placeholder lines on resume previews |
| `--sheet-edge` | `#E9E2D4` | Thin edge on thumbnails |
| `--skill-chip` | `#D9CFCD` | Skill chips in the Skills first thumbnail |
| `--rule-light` | `#CFC6B8` | Heading rule in the Compact template |

SVG `stroke` and `fill` attributes keep the raw hex values, because attributes cannot read CSS variables. `--warning` is used only this way. One thumbnail on the landing page uses plain `#fff`.

Rules: gold is only for main actions, AI moments and progress. Use `--muted` for small text on cream, not `--taupe`.

### Type

| Font | Weights | Use |
|---|---|---|
| Hanken Grotesk | 400, 500, 600, 700 | Interface. 700 is for the wordmark. |
| STIX Two Text | 400, 600 | Only inside the resume sheet |
| JetBrains Mono | 400, 500 | LaTeX code and file names |

| Style | Web | Mobile | Weight, tracking |
|---|---|---|---|
| Hero headline | 74 px | 43 px | 600, -0.045em |
| Closing headline | 76 px | 42 px | 600, -0.045em |
| Section heading | 48 px | 33 px | 600, -0.035em |
| Screen heading | 46 px (AI fill 40, My details 32) | 30 px (AI fill, My details 28) | 600, -0.03 to -0.035em |
| Small heading | 23 px | 21 px | 600, -0.02em |
| Body | 16 to 19 px | 16 to 17 px | 400, line height 1.5 to 1.55 |
| Labels and notes | 14 to 15 px | 14 to 15 px | 400 to 600 |
| Wordmark | 34 px | 28 px | 700, -0.045em |

Fonts are the Latin subset. Add other subsets if names in other scripts must use these fonts.

### Shape

Buttons 11 px radius, large landing buttons 12, inputs 10, cards 22 on web and 18 on mobile, popovers 16, bottom sheets 20. Resume sheets have square corners. Controls are at least 44 px high.

## 6. Components

| Component | Where | Notes |
|---|---|---|
| Primary button | All screens | Gold, 48 to 58 px high. Hover lifts 2 px, press scales to .97. |
| Quiet button | Templates, My details, Editor, AI fill | Cream |
| Dark button | Landing, Editor | Umber, or ink on the gold section |
| Attach button | Create profile, My details, AI fill | Dashed outline with paperclip over a real file input |
| Underlined input | Create profile, AI fill | Bottom border turns gold on focus |
| Text area | My details | Cream-white box, gold border on focus |
| Segmented control | Landing, My details, mobile Editor | Text or file, Old or Updated, .md or .txt, Code or Preview |
| Filter buttons | Templates | Single choice |
| Tag | My details, AI fill | "Updated" and "Missing" |
| Template tile | Templates | 7 thumbnails drawn in HTML: Classic, Centered, Ruled, Compact, Banner, Dated, Skills first |
| Add your own tile | Templates | Idle, reading, ready |
| Resume sheet | All except Templates | One layout, restyled by template |
| Section row | My details | Opens and closes, shows file count and tag |
| File row | My details | File name, status and remove button |
| Section file view | My details, Landing | The .md or .txt text |
| AI add panel | My details | Paste, sorting, done |
| Code view | Editor | Line numbers, colours, open file tabs |
| Popover or bottom sheet | Editor | ATS score and AI help |
| Step progress | AI fill | Three bars |
| Question row | Landing | Native `details` element |

## 7. Interactions and states

Every state below has a picture in `reference/<screen>/`. Times are simulated in the prototype.

- **Landing:** hero lines scatter and sort on a 10 s loop, files float, the name strip moves on a 36 s loop, and sections rise as they enter the view (CSS scroll timelines, so browsers without them show the sections normally). Tap a template to restyle the resume. Pick a file and switch .md or .txt. Questions open and close.
- **Create profile:** the resume updates as you type. Attaching an old resume shows "Reading", then "is attached" after 1.8 s.
- **Templates:** filters hide templates that do not match. Tags: Classic, Centered, Ruled and Dated are Formal, Compact is Dense, Banner is Bold, Skills first is Student. Add your own scans for 2.8 s, then shows "Your template".
- **My details:** one section open at a time, Education first. Text or file view, .md or .txt for all sections. Attaching a file shows "AI is reading your file" for 1.9 s, then adds it to the list and to the section file under "Read from". Files can be removed. "AI add to sections" sorts for 2.3 s, marks Projects, Experience and Tech stack as Updated, and lets you choose Old or Updated for each. The selected version is the one used, and both can be edited.
- **Editor:** hovering a code line highlights the same section in the resume, and the reverse (web). Tabs open `main.tex`, `projects.md` and `education.md`. ATS score and AI help open panels, one at a time. An AI help action shows a scan line and "Compiling" for 1.9 s, then its result. Download goes to Saving, then Saved.
- **AI fill:** step 1 picks sections and the preview updates at once. Step 2 asks about missing certifications, by typing, attaching or skipping. Step 3 fills the resume line by line. Certifications appear only if one was given.
- **Reduced motion:** all animations and transitions turn off and every element shows its final look.
- **Keyboard:** visible focus outline on every control.

### Reference pictures

- `web/01-landing`: default, file-education, file-education-txt, question-open, template-banner, template-centered, template-compact, template-dated, template-ruled
- `web/02-create-profile`: default, resume-attached, resume-reading, typing
- `web/03-templates`: default, filter-bold, filter-dense, filter-formal, filter-student, template-reading, template-ready
- `web/04-my-details`: attach-done, attach-reading, attach-removed, default, file-md, file-txt, hobbies-open, sorted-old, sorted-updated, sorting
- `web/05-editor`: ai-help, ats-score, compiling, default, file-projects, fits-one-page, highlight, saved, saving
- `web/06-ai-fill`: certificate-read, certificate-reading, default, filled, question, unticked
- `mobile/01-landing`: default, file-education, file-education-txt, question-open, template-banner, template-centered, template-compact, template-dated, template-ruled
- `mobile/02-create-profile`: default, resume-attached, resume-reading, typing
- `mobile/03-templates`: default, filter-bold, filter-dense, filter-formal, filter-student, template-reading, template-ready
- `mobile/04-my-details`: attach-done, attach-reading, attach-removed, default, file-md, file-txt, hobbies-open, sorted-old, sorted-updated, sorting
- `mobile/05-editor`: ai-help, ats-score, compiling, default, file-projects, fits-one-page, preview, saved, saving
- `mobile/06-ai-fill`: certificate-read, certificate-reading, default, filled, question, unticked

Pictures were taken with motion turned off, so moving parts show their final position. The web Editor hover link is `highlight`.

## 8. Assets

The design has no photos, bitmap images or video. Icons are inline SVG in the screens, and the files here are the same drawings.

| Icon | Used in |
|---|---|
| `add-template.svg` | mobile/03-templates, web/03-templates |
| `alert.svg` | mobile/05-editor, web/05-editor |
| `arrow-left.svg` | mobile/05-editor, mobile/06-ai-fill, web/05-editor, web/06-ai-fill |
| `check.svg` | mobile/05-editor, web/05-editor |
| `chevron-down.svg` | mobile/04-my-details, web/04-my-details |
| `close.svg` | mobile/04-my-details, mobile/05-editor, web/04-my-details, web/05-editor |
| `file.svg` | mobile/01-landing, mobile/04-my-details, web/01-landing, web/03-templates, web/04-my-details |
| `illustration-ats-score.svg` | mobile/05-editor, web/05-editor |
| `illustration-check-ring.svg` | mobile/01-landing, web/01-landing |
| `paperclip.svg` | mobile/01-landing, mobile/02-create-profile, mobile/04-my-details, mobile/06-ai-fill, web/01-landing, web/02-create-profile, web/04-my-details, web/06-ai-fill |
| `plus.svg` | mobile/01-landing, web/01-landing |

In the question rows, `plus` turns 45 degrees to become a close mark. `chevron-down` turns 180 degrees when a section is open. `file` is drawn in taupe, or `--code-command` on dark.

Logo: the screens set the wordmark as live text in Hanken Grotesk 700. `assets/logo/` holds outlined copies for places where the font is not available. No separate symbol or favicon was designed.

Template thumbnails, crop marks and the placeholder lines are HTML and CSS, not image files.

## 9. Changes made after the first version

All of these are in the files.

1. The first draft was six plain screens in blue. It was replaced with the brown, gold and cream palette, new fonts and animation.
2. Web and mobile became separate layouts, 12 screens in total.
3. The landing page grew from a hero, three steps and a closing section to the nine sections listed above.
4. Each section got its own .md or .txt file and file attachments.
5. AI fill shows the source files for each section and accepts a certificate file.
6. Create profile gained "Start from an old resume", plus Portfolio and GitHub on web.
7. Templates gained filters, descriptions and "Pick up where you left off".
8. The Editor gained file tabs and, on web, a status bar.
9. The name changed from the placeholder "Project Two" to "Texume".
10. The wordmark was enlarged from 18 px to 34 px on web and 28 px on mobile, and the footer name was enlarged too.

## 10. Simulated or not designed

**Simulated in the prototype:** Google sign-in, AI reading, sorting and writing, LaTeX compiling, ATS scoring, saving and PDF download. Attached files show their name only and their contents are never read. The code view cannot be typed in, although the product needs a real LaTeX editor. Data does not carry between screens.

**Sample content:** Asha Rao and all her details, Weather Desk, Campus Lab, the file names and the score of 84.

**Not designed yet:** tablet layout, dark mode, error and empty states, sign-in errors, managing several profiles, account settings and sign out. Ask before inventing these.

**Copy that sets product rules:** AI only rewrites what the user gave it, asks when something is missing, and the user approves changes.

## 11. Planned stack

Discussed with the owner: Python with FastAPI, MongoDB for user data, Clerk for sign-in with Google, and a LaTeX compiler on the server. The AI provider is not decided.

## 12. Checks done on this package

- All 13 design files matched the live canvas when exported.
- 102 screen states were compared with the original at the design size, pixel by pixel. The only difference was faint text smoothing on one line of the web Create profile preview.
- Every animation on all 12 screens has the same timing and keyframes as the original.
- The screens open from disk with no network requests, script errors or missing files.
- Every font weight included is used, and every one used is included.

One export limit: the design tool's own editor files are not included. `js/runtime.js` replaces them.
