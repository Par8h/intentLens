# How to build IntentLens with Claude Code

This file is for you (the human). It tells you what to paste into Claude Code at
each step. Claude Code reads `CLAUDE.md` on its own at the start of every session.

## 0. Before you start (15 minutes)
- Install Node.js 20 or newer and git.
- Install Claude Code and sign in (see https://code.claude.com/docs).
- Create accounts: GitHub, Vercel (sign in with GitHub). Optional: Google AI Studio
  for a free Gemini key.
- Unzip this kit into an empty folder, e.g. `intentlens/`, then:
  `cd intentlens && git init && claude`

## 1. Kickoff prompt (paste as your first message)
```
Read CLAUDE.md, PLAN.md and everything in docs/ before writing any code.
Then give me a 10-line summary of what you will build and list anything in the
specs that is unclear or contradictory. Do not write code yet.
```
Answer its questions. If it proposes changing the stack, say no unless the
reason is strong, and have it add a DECISIONS.md entry.

## 2. Build phase by phase
For each phase N from 0 to 7, paste:
```
Build Phase N of PLAN.md. Follow CLAUDE.md. Work through the boxes in order,
run the checks, tick only what actually passes, then run npm run verify and a
build with no env vars. Finish with: what you built, what you tested, anything
you could not finish, and the exact commands I should run.
```
Tip: use plan mode (Shift+Tab in the terminal) for Phases 1 and 3; ask Claude to
show the plan before editing.

After Phase 0, deploy (see docs/DEPLOY.md), then tell Claude:
```
The Vercel URL is <url>. Add it to README.md and tick the deploy check.
```
After each later phase: `git push`, wait for Vercel, click through the new screens
on the live URL.

## 3. If something breaks
```
npm run verify fails with the output below. Find the root cause, fix it with the
smallest change, and explain what was wrong.
<paste output>
```
```
The deployed site shows <symptom> on <page> but local works. Check
docs/DEPLOY.md "Known serverless behaviour" and the Vercel build log below.
<paste log>
```

## 4. Asking for changes later
Use the slash commands in `.claude/skills/`:
- `/change-request <what you want>`: any feature or behaviour change
- `/add-campaign <describe the advertiser and targeting>`
- `/add-sample-page <topic or angle>`
- `/verify`: run every check and the no-key build
- `/ship <one-line summary>`: verify, commit and push (Vercel redeploys)

Examples:
- `/change-request add an "urgency" signal (e.g. sale ends today) that boosts bids for retail campaigns`
- `/change-request show a cost estimate per 1,000 pages for each classifier tier on How it works`
- `/add-campaign a fintech app targeting finance pages in India, research or comparison intent, low risk only, $3.20 base CPM`

## 5. Time budget (36-48 hour case)
| Block | Hours |
| --- | --- |
| Phases 0-2 | 3-4 |
| Phase 3 | 2-3 |
| Phases 4-5 | 4-5 |
| Phases 6-7 | 2-3 |
| Your review, demo rehearsal, case document | the rest |
