# IntentLens

A contextual-targeting prototype built for the Media.net APM case study.
IntentLens reads a web page, labels its topic, reader intent, sentiment, brand
suitability and quality, and shows how those labels change which ad wins an
auction, how they become a curated deal, and what lift a holdout test measures.

**Live demo:** _add your Vercel URL here after Phase 0_

## What's in this repo before the build
| File | For | Purpose |
| --- | --- | --- |
| `INSTRUCTIONS.md` | You | What to paste into Claude Code at each step |
| `CLAUDE.md` | Claude Code | Project rules it reads every session |
| `PLAN.md` | Claude Code | Phased build plan with acceptance checks |
| `docs/PRD.md` | Both | Product spec, screens, demo script |
| `docs/ARCHITECTURE.md` | Both | Modules, data flow, change map |
| `docs/DATA_CONTRACTS.md` | Both | Every schema |
| `docs/DEPLOY.md` | You | Free deployment on Vercel (and Replit notes) |
| `docs/DECISIONS.md` | Both | Why things are built this way |
| `.claude/skills/` | Claude Code | `/change-request`, `/verify`, `/add-campaign`, `/add-sample-page`, `/ship` |
| `config/` | Both | Campaigns, taxonomy, auction and experiment tunables |
| `data/sample-pages/` | App | Eight original sample articles |

## Run locally (after the build)
```
npm install
npm run dev        # http://localhost:3000
npm run verify     # lint, typecheck, tests, build
```

## Deploy
See `docs/DEPLOY.md`. Short version: push to GitHub, import into Vercel, deploy.
No environment variables are required.

## Note
All advertisers, publishers and articles are fictional. All experiment numbers
are simulated.
