---
name: change-request
description: Make a feature or behaviour change to IntentLens safely. Use for any request to add, change or remove functionality, signals, screens, rules or copy.
argument-hint: [describe the change]
---

Change requested: $ARGUMENTS

Follow these steps in order.

1. **Understand.** Restate the change in one or two sentences. If it is ambiguous
   in a way that changes what you build, ask one question and stop.
2. **Locate.** Use the change map in `docs/ARCHITECTURE.md` section 6 to list the
   files you will touch. Prefer config changes over code changes.
3. **Plan.** Show a short plan: files, what changes in each, tests to add or update,
   docs to update. If the change touches more than 5 files, alters a schema in
   `docs/DATA_CONTRACTS.md`, or reverses an entry in `docs/DECISIONS.md`, wait for
   the user's OK before editing. Otherwise continue.
4. **Implement** the smallest change that does the job. Keep the layer rule
   (`app -> pipeline -> core`) and keep `src/core` pure.
5. **Schema changes:** update `src/core/contracts.ts`, `docs/DATA_CONTRACTS.md`,
   bump `schemaVersion`, run `npm run fixtures`.
6. **Tests:** add or update tests for the new behaviour, including one failure or
   edge case.
7. **Docs:** update `docs/PRD.md` if user-visible behaviour changed; add a
   `docs/DECISIONS.md` entry if a design choice was made; add one line to
   `CHANGELOG.md`.
8. **Verify:** run `npm run verify`, then confirm the build works with no env vars.
9. **Report:** what changed (files), how to see it in the UI, what was tested,
   and anything left undone.
