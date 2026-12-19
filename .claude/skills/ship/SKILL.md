---
name: ship
description: Verify, commit and push IntentLens so Vercel redeploys.
argument-hint: [one-line summary]
disable-model-invocation: true
---

Summary for this release: $ARGUMENTS

1. Run the same checks as the verify skill (`.claude/skills/verify/SKILL.md`).
   Stop and report if any fail.
2. Show `git status` and the list of changed files. Make sure no `.env*` file or
   secret is staged.
3. Commit with the message: `$ARGUMENTS`.
4. Push the current branch. If it is `main`, remind the user that Vercel will
   redeploy production; otherwise give the preview-branch note.
5. Tell the user to open the deployment in a private window and run the demo
   script in `docs/PRD.md` section 8.
