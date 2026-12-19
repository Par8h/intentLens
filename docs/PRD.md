# IntentLens: product requirements (MVP)

## 1. Problem
Third-party cookies survived in Chrome, so contextual targeting can no longer win
just by being "the privacy-safe option". It has to win on performance. Classic
contextual (keyword lists mapped to broad IAB categories) misreads tone, cannot
tell a reader who is browsing from one who is about to buy, and over-blocks news
with crude brand-safety keyword lists. Publishers are also losing search traffic
to AI answers, so each impression must earn more.

**Product thesis:** move contextual from "what is this page about" to "what is the
reader trying to do, and is this a good place for my brand", computed offline per
URL, attached to bid requests with a single cache read, sold as curated deals, and
proven with holdout tests.

## 2. Users
| User | Job to be done | What they see in the MVP |
| --- | --- | --- |
| Advertiser / agency trader | Reach readers close to buying, safely | Auction simulator, deal builder, experiment results |
| Publisher yield manager | Earn more per impression without user data | eCPM and fill in the experiment view |
| SSP product/ops team (Media.net) | Understand and tune the system | How-it-works page, config files, analyzer details |
| Hiring panel (the real audience) | Judge product thinking in 5 minutes | Overview page with a guided demo |

## 3. Screens (MVP)
1. **Overview** (`/`): one-paragraph thesis, a 4-step guided demo ("Analyze a page ->
   See the auction -> Build a deal -> Read the results"), and the key assumptions.
2. **Page analyzer** (`/analyze`): pick a sample page or paste a URL or raw text.
   Shows the ContextSignal as a readable card: categories with confidence,
   intent stage with rationale, sentiment, suitability tier and flags, quality
   score, entities, keywords, summary. Shows which tier produced it
   (fixture / heuristic / LLM), latency and cache status. A "show JSON" toggle.
   "Built-in vs AI labels" compares the two classifiers field by field (sample
   pages use their pre-computed AI label, so this works with no key). "Download
   run (JSON)" saves the signal, both auction modes and a simulated experiment
   as one file.
3. **Auction simulator** (`/auction`): choose a page and a mode (contextual vs
   control). Shows the OpenRTB-style bid request with context fields filled, every
   campaign with eligible/ineligible and the reasons, relevance score, bid, the
   floor, the winner and the clearing price. Side-by-side compare of both modes.
4. **Deal builder** (`/deals`): set rules (categories, intent stages, minimum
   suitability, geo). Shows matching sample pages, estimated daily reach
   (simulated), a deterministic deal ID, and the `pmp` snippet a DSP would see.
   "Find pages like this one" ranks the other sample pages by similarity (shared
   distinctive words and categories) and can add a match's category to the rules.
   "Describe the audience" turns a plain-language brief ("Readers in India
   comparing Goa hotels, ready to book, nothing near news") into the rules, with
   one note per choice and a badge saying whether the AI or the built-in parser
   read it. Things to avoid only make suitability stricter; they are never
   targeted. A brief that matches nothing leaves the rules as they were; one that only
   states risk changes just the suitability limit.
5. **Experiment** (`/experiment`): seeded simulation of N impressions split into
   treatment (contextual) and control. Shows CTR and CVR with 95% confidence
   intervals, eCPM, fill rate, coverage, lift and a plain-language verdict. Seed and N
   are adjustable. Clearly labelled as simulated.
6. **How it works** (`/how-it-works`): architecture diagram, the real-time vs
   offline split, latency budget, tiered model cost logic, rollout plan, risks.

## 4. User stories and acceptance
- As a trader, I paste a travel article URL and within ~10 seconds see an intent
  stage and suitability tier with a one-line reason for each.
- As a trader, I switch the auction to control mode and see a different, less
  relevant winner, with the reasons shown.
- As a trader, I build a "travel, research to purchase-ready intent, low risk" deal
  and get a deal ID plus the pages it would cover.
- As a trader, I describe the readers I want in one sentence and get the deal
  rules filled in, with the reason for each, which I can then adjust by hand.
- As a yield manager, I see eCPM and fill for treatment vs control with intervals.
- As a panel member with no API key configured, every screen still works using
  sample pages and pre-computed fixtures.
- As a panel member, I can read on one page how the system would work at
  Media.net scale and why it is built this way.

## 5. Scope
**MVP (build now):** six screens above; 8 original sample pages across travel,
finance, autos, health-adjacent news, sports, tech, food and a hard-news story;
10 seed campaigns; heuristic classifier; optional LLM classifier (Gemini free
tier or Anthropic); live URL fetch with SSRF guard; in-memory cache; seeded
experiment simulator; free Vercel deployment.

**Built after the MVP (backlog, D-020):** "find pages like this one" (word-based
vectors, no key needed); side-by-side heuristic vs LLM comparison; export of a
run as JSON; optional shared label cache on Upstash Redis; plain-language brief
to deal rules (D-021).

**Nice to have:** neural embeddings for similarity (behind an API key); dark mode.

**Out of scope:** real bidding, real DSP connections, user identity of any kind,
databases, authentication, video/CTV, non-English pages.

## 6. Success metrics (for the case document; the MVP simulates them)
- Coverage: share of impressions with a context signal attached
- Classification precision on a labelled sample
- Added p99 latency on the auction path (target: one cache read, under 5 ms)
- CTR and conversion lift vs holdout
- Publisher eCPM and fill change
- Share of buyer spend through contextual deals
- Cost per thousand URLs classified (tiered model mix)

## 7. Risks the product must show it handles
Unseen URLs (domain fallback), paywalled or JS-only pages (fetch failure path),
misclassification (confidence shown, low confidence -> conservative suitability),
over-blocking news (suitability tiers, not keyword blocks), sensitive categories
(flagged, never used to profile people), LLM cost and quota (tiering, cache,
rate limit), SSRF via URL input (guard).

## 8. Demo script (5 minutes)
1. Overview: thesis in two sentences.
2. Analyzer: open the Goa beach-stays sample; point at intent = comparison and
   suitability = low risk. Then the airline-incident news sample: suitability is
   medium risk, not blocked, with the reason.
3. Auction: same travel page, contextual vs control. Winner changes from a generic
   ad to the hotel campaign; clearing price rises.
4. Deals: build the travel-intent deal; show deal ID and reach.
5. Experiment: 20,000 simulated impressions; show lift and intervals; say what a
   real rollout would measure.
6. How it works: latency rule and tiered cost model.
