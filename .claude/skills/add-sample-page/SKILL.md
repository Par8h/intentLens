---
name: add-sample-page
description: Add an original sample article to data/sample-pages and regenerate fixtures for IntentLens.
argument-hint: [topic or angle]
---

Sample page to add: $ARGUMENTS

1. Write an original article (200 to 600 words) on the topic. Do not copy or
   closely paraphrase any real article. Use a fictional publisher and a URL on an
   `example-*.com` style domain.
2. Save it as `data/sample-pages/<id>.json` following the SamplePage schema in
   `docs/DATA_CONTRACTS.md`, including `simulatedDailyImpressions` and `expected`
   labels you believe are correct.
3. Run `npm run fixtures`, then `npm test`.
4. Report the generated ContextSignal (categories, intent, suitability) and whether
   it matches your `expected` labels. If not, say which classifier rule missed.
5. Add one line to `CHANGELOG.md`.
