# Phase 9 handoff: separate landing page

## Completed
`landing/` is a plain page with its own fonts, made to be hosted apart from the app. The app sleeps when idle and its own home page sleeps with it; this page opens at once and calls `/health` to wake the app while the visitor reads. The app is unchanged.

## Verified
In Chromium at 1280, 390 and 320 pixels wide: no sideways scrolling, no axe findings, the three template buttons work, all fonts load, and `/health` is called once. Not tested: the page on a real host.

## Owner actions
1. Merge. The app is redeployed as usual.
2. In Render: New, Static Site, this repository, branch `main`, publish directory `landing`, no build command.
3. Before promoting it: turn on billing for Gemini.

## Keep in step
The page states the daily limit, where text is sent and what cannot be done yet. Change it when those change. The sharing picture, `landing/share.png`, is loaded from `main` on GitHub.

## Next
No phase is planned. Wait for the owner.
