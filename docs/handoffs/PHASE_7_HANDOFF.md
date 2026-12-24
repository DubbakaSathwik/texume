# Phase 7 handoff: ATS score

## A. Phase
Phase 7, on branch `phases-6-to-8`. Date: 24 Dec 2026 (UTC). Built together with Phases 6 and 8, because the owner asked for all phases in one pull request.

## B. Completed
- **Before it starts:** role, Student or fresher / Experienced, and job description. Students and freshers may leave the description empty.
- **Three reviews at the same time** from Gemini, Groq and NVIDIA: score, summary, strengths, layout, missing things, missing words, what to fix first.
- **Final review:** weighs the three, says where they agree and differ, and gives one score between their lowest and highest.
- **Measured in the PDF, not by AI:** length, email, phone, columns, readable text.
- The last review of each resume is kept for 30 days. The screen says when the resume has changed since.

## C and D. Verified, with results
See `docs/TEST_REPORT.md`.

## E. Security review
- Needs sign-in and works only on the person's own resume. One review counts as one daily AI action, at most two a minute.
- Name, email, phone and links are removed before sending. Resume and job description are marked as data.
- Answers must fit a fixed shape, are shown as plain text, and never change the resume.

## F. Open issues
1. It is an AI estimate, not a real ATS, and the screen says so. Scores differ between tries.
2. Each review uses one or two of Groq's 100 daily requests, which everyone on the site shares.
3. If a service is down, its review is missing and named. If only one answers, there is no final review.
4. **Gemini's free plan may use what it receives.** Turn on billing before real people use the score.
5. Very long resumes are cut at 8,000 letters for the review.

## G. Structure
`backend/app/services/reviewing.py`, `Services.reviewers` in `ai.py`, `frontend/src/screens/ats-review.tsx`.

## H. Environment
Nothing new. All three keys must be set in Render: `GEMINI_API_KEY`, `GROQ_API_KEY`, `NVIDIA_API_KEY`.

## I. Test accounts
None kept.

## J. Backend summary
MongoDB collection `reviews`, from migration `m0003_reviews_and_history`.

## K. File storage
None.

## L. Checklist
- [x] Three separate reviews and one final review, with the real services
- [x] Works when one or two services fail
- [x] Contact details are not sent
- [ ] Merged and deployed by the owner

## M and N. Next phase
Phase 8, already done. See `PHASE_8_HANDOFF.md`.
