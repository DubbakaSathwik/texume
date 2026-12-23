# Texume: working rules

Read `docs/PROJECT_STATE.md` first, then the newest file in `docs/handoffs/`.

- **Stop after every phase.** Write `docs/handoffs/PHASE_<n>_HANDOFF.md`, including instructions for the next phase, then wait for the owner. This owner instruction overrides "continue automatically" in the master build prompt.
- The owner merges to `main`. Work on feature branches and never deploy directly.
- Never put secrets in code, logs, docs or chat.
- Only `backend/app/repositories/` may touch MongoDB collections.
- Report only what was actually run. Say plainly what was not tested.
- The design in `design/` is the visual reference. `design/js/runtime.js` is prototype-only and must not be used in the app.
