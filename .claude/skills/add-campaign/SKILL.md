---
name: add-campaign
description: Add or edit a seed advertiser campaign in config/campaigns.json for the IntentLens auction and deal demos.
argument-hint: [advertiser, vertical, targeting, base CPM]
---

Campaign to add or edit: $ARGUMENTS

1. Read the Campaign schema in `docs/DATA_CONTRACTS.md` and the existing entries in
   `config/campaigns.json`.
2. Write the entry with a unique kebab-case `id`, a fictional advertiser name
   (never a real company's name or trademark), a short creative, a realistic base
   CPM in USD (0.50 to 8.00), and targeting that uses only category ids, intent
   stages and suitability tiers that exist in `config/taxonomy.json`.
3. Edit only `config/campaigns.json` unless the user asked for more.
4. Run `npm test` (config validation runs at load) and show, using the core
   auction function, which sample pages this campaign would now win in contextual
   mode.
5. Add one line to `CHANGELOG.md`.
