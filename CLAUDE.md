# IntentLens: project instructions for Claude Code

IntentLens is a contextual-targeting MVP built for a Media.net APM case study. It
reads a web page, labels it (topic, intent stage, sentiment, brand suitability,
quality) and shows how those labels change ad selection, deal packaging and
measured lift. It is a demo for a hiring panel: it must always load, always work
without API keys, and explain itself.

## Read before you work
- `PLAN.md`: the phased build plan. Work on the first unchecked phase only. Tick
  boxes as acceptance checks pass. Never skip a phase's checks.
- `docs/PRD.md`: what the product does and why (screens, user stories, scope).
- `docs/ARCHITECTURE.md`: modules, dependency rules, data flow, change map.
- `docs/DATA_CONTRACTS.md`: the schemas. Code must match them exactly.
- `docs/DEPLOY.md`: hosting and environment variables.
- `docs/DECISIONS.md`: decisions already made. Do not reverse one silently; add
  a new entry that supersedes it.

## Stack (do not change without a DECISIONS.md entry)
- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- zod for every schema and for parsing config and env
- vitest for tests
- No database. Config and seed data live in JSON under `config/` and `data/`.
- Node runtime for API routes (not Edge): page fetching needs Node APIs.
- Hosting: Vercel Hobby (free). See `docs/DEPLOY.md`.

## Commands
- `npm run dev`: local dev server on http://localhost:3000
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run build`
- `npm run verify`: lint + typecheck + test + build, in that order
- `npm run fixtures`: regenerate `data/fixtures/` from `data/sample-pages/`

## Architecture rules (the reason later changes stay easy)
1. Three layers, imports point one way only: `src/app` -> `src/pipeline` -> `src/core`.
   `src/core` is pure TypeScript: no fetch, no fs, no env, no React, no Next.
2. Every number a product person might tune (bids, floors, weights, thresholds,
   taxonomy, campaigns) lives in `config/*.json`, validated by zod in
   `src/lib/config.ts`. Never hard-code tunables in logic.
3. Classifiers sit behind one interface (`Classifier` in `src/pipeline/classify/types.ts`).
   LLM providers sit behind one interface (`LlmProvider`). Adding a provider or
   classifier must not touch callers.
4. The auction path never calls a model or fetches a page. It reads a ContextSignal
   that was computed beforehand (this mirrors the real latency rule). Its only I/O
   is the label-store read: memory, then at most one bounded Redis GET when the
   shared cache is configured (D-020).
5. Graceful degradation is mandatory: LLM missing, quota hit, timeout or bad JSON
   -> fall back to the heuristic classifier and say so in the UI (`source` field).
6. Every API route validates input and output with the zod schemas and returns
   `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.
7. Simulated numbers are always labelled "simulated" in the UI.

## Code conventions
- Small files (under ~200 lines), named exports, no default exports except Next pages.
- Pure functions in `src/core` take everything they need as arguments (config included).
- Deterministic randomness only: use `src/lib/random.ts` (seeded). Same seed, same output.
- UI: Tailwind utility classes, components in `src/components/`. Keep a calm, neutral
  look: white surfaces, one accent colour, clear labels, no gradients.
- Comments explain why, not what.

## Testing
- Every function in `src/core` has unit tests in `tests/core/`.
- Classifier fallbacks and SSRF guard have tests in `tests/pipeline/`.
- A change is done only when `npm run verify` passes.

## Guardrails
- Never commit secrets. Keys come from env only; `.env.local` is gitignored.
- The app must build and run with no env vars set. Check this before finishing a phase.
- Live URL fetching must go through `src/pipeline/fetchPage.ts` (SSRF guard, size and time limits).
- Do not copy article text from real websites into the repo. Sample pages in
  `data/sample-pages/` are original text written for this project.
- Do not use Media.net's logo or styling. The footer may say
  "Prototype for the Media.net APM case study".

## When asked for a change
Follow `.claude/skills/change-request/SKILL.md` even if the user does not type the
command: locate the module with the change map in `docs/ARCHITECTURE.md`, state the
plan in a few lines, make the smallest change, update tests and docs, run
`npm run verify`, and add a line to `CHANGELOG.md`.
