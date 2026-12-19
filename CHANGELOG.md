# Changelog

One line per change, newest first. Format: `YYYY-MM-DD  phase/area  what changed`.

- 2026-12-20  phase 7  Owner confirmed the deployed URL on a real phone in a private window; all Phase 7 checks pass.
- 2026-12-20  phase 7  Error boundary at the root, global-error and not-found pages; postJson explains platform timeouts and gateway errors by status; README rewritten; full demo passed on the deployed URL with the key (desktop and 375 px) and with no key on a Vercel preview deployment (the key is production-only); D-019.
- 2026-12-20  phase 6  Overview and How it works confirmed on https://intent-lens-hazel.vercel.app; the deployment reports llm "off", so the demo-mode banner shows there.
- 2026-12-20  phase 6  Overview (thesis, guided 4-step demo with figures computed from config and fixtures, assumptions), How it works (two-lane architecture, offline vs real time, latency budget and cost levers read from config, rollout gates, risks), demo-mode banner from /api/health, PageHeader, icon.svg, skip link, heading and contrast fixes; Lighthouse accessibility 100 on all pages; D-018.
- 2026-12-20  phase 5  Demo steps 4 and 5 confirmed on https://intent-lens-hazel.vercel.app (deal IL-F9EDE820, 29,400 simulated daily impressions; seed 2027 gives the same numbers after reload).
- 2026-12-19  phase 5  Experiment screen explains sparse conversions with the run's own counts; rates in experiment.json unchanged (D-017).
- 2026-12-19  phase 5  Deals and Experiment screens: POST /api/deals (rules -> deal ID, floor, simulated reach, matching and left-out pages with reasons, pmp snippet with copy) and POST /api/experiment (N bounded by experiment.json, uint32 seed); deal builder opens on IL-F9EDE820; experiment keeps N and seed in the URL, metric cards with Wilson CIs, SVG chart, every number labelled simulated; D-017.
- 2026-12-19  phase 4  Demo steps 2 and 3 confirmed on https://intent-lens-hazel.vercel.app (Goa: $4.77 via IL-F9EDE820 vs $0.98 control).
- 2026-12-19  phase 4  Analyzer and Auction screens: signal card (categories, intent, suitability, tone/quality, entities), source/latency/cache badges, JSON toggle, error states; POST /api/auction (sampleId, url or client signal; domain fallback from `auction.json`), compare-both view, highlighted bid request, candidates with reasons, winner card, simulated timing strip; D-016.
- 2026-12-19  phase 3  Fixtures regenerated with gemini-3.5-flash-lite (tier1 7/8, intent 8/8, suitability 8/8); Goa contextual auction now $4.77; D-015.
- 2026-12-19  phase 3  Gemini provider moved to the Interactions API (generateContent returns 404 for new keys); provider error messages now appear in fallbackReason; D-014.
- 2026-12-19  phase 3  Live URLs and the AI tier: SSRF-guarded fetchPage (DNS-pinned check, redirects re-checked, 6 s / 2 MB), Readability extraction, Gemini and Anthropic REST providers + mock, LLM classifier with heuristic fallback and reasons, fixed-window rate limit, /api/analyze accepts `url`; D-013.
- 2026-12-19  phase 2  Pipeline without AI: heuristic classifier (config-driven rules), fixtures + static registry (`npm run fixtures`), LRU cache with TTL by section, analyzePage orchestrator, POST /api/analyze for sampleId and text; heuristic eval 8/8 tier1, 8/8 suitability; D-012.
- 2026-12-19  phase 1  Core domain: contracts, url, text, taxonomy, targeting, auction (floors, deal priority, control mode), bid request (snapshot), deals (seed deal IL-F9EDE820), seeded experiment with Wilson CIs and z-test verdict; config/deals.json; 125 tests, 100% line coverage of src/core; D-011.
- 2026-12-19  phase 0  Vercel deploy confirmed at https://intent-lens-hazel.vercel.app/.
- 2026-12-19  phase 0  Next.js 16.5 skeleton: env and config loaders (zod, build fails on bad config), /api/health, nav with six placeholder pages, footer, vitest; decisions D-008 to D-010.
- 2026-12-19  kit  Initial specs, plan, config, sample pages and Claude Code skills.
