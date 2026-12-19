---
name: verify
description: Run every IntentLens quality check, including a build with no environment variables, and report results.
disable-model-invocation: true
---

Run these and report each result as pass or fail with the key error lines:

1. `npm run lint`
2. `npm run typecheck`
3. `npm test`
4. `npm run build`
5. A build with no env vars set: `env -u LLM_PROVIDER -u GEMINI_API_KEY -u GEMINI_MODEL -u ANTHROPIC_API_KEY -u ANTHROPIC_MODEL npm run build`
   (on Windows PowerShell, start a shell with those variables removed instead).
6. Start the app (`npm run start` after the build), call `/api/health`,
   `/api/analyze` with the first sample id, and `/api/auction` with the same id in
   both modes; confirm each returns `ok: true`. Stop the server afterwards.
7. Check that every box ticked in `PLAN.md` for the current phase is really done.

If anything fails, find the root cause and propose the smallest fix. Do not change
tests just to make them pass.
