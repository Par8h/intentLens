import { z } from "zod";
import appJson from "../../config/app.json";
import auctionJson from "../../config/auction.json";
import campaignsJson from "../../config/campaigns.json";
import dealsJson from "../../config/deals.json";
import experimentJson from "../../config/experiment.json";
import taxonomyJson from "../../config/taxonomy.json";
import {
  AppConfigSchema,
  AuctionConfigSchema,
  CampaignsConfigSchema,
  DealsConfigSchema,
  ExperimentConfigSchema,
  TaxonomyConfigSchema,
  type AppConfig,
  type AuctionConfig,
  type Campaign,
  type DealsConfig,
  type ExperimentConfig,
  type TaxonomyConfig,
} from "@/core/configSchemas";
import { dealId } from "@/core/deals";

export type Config = {
  app: AppConfig;
  taxonomy: TaxonomyConfig;
  campaigns: Campaign[];
  auction: AuctionConfig;
  experiment: ExperimentConfig;
  deals: DealsConfig;
};

export type RawConfig = Record<keyof Config, unknown>;

function parseFile<T>(file: string, schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid config/${file}.json:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

// Checks that span files: every id a campaign or floor table mentions must exist
// in the taxonomy, otherwise targeting would silently never match.
function crossCheck(c: Config): string[] {
  const problems: string[] = [];
  const ids = new Set(c.taxonomy.categories.map((cat) => cat.id));
  const tier1s = new Set(c.taxonomy.categories.map((cat) => cat.tier1));
  const known = (ref: string) => ids.has(ref) || tier1s.has(ref);

  const seen = new Set<string>();
  for (const cat of c.taxonomy.categories) {
    if (seen.has(cat.id)) problems.push(`taxonomy: duplicate category id "${cat.id}"`);
    seen.add(cat.id);
    if (!cat.id.startsWith(`${cat.tier1}.`)) {
      problems.push(`taxonomy: category "${cat.id}" does not start with its tier1 "${cat.tier1}"`);
    }
  }
  if (!ids.has(c.taxonomy.heuristic.fallbackCategoryId)) {
    problems.push(`taxonomy: heuristic.fallbackCategoryId "${c.taxonomy.heuristic.fallbackCategoryId}" is not a category id`);
  }
  if (!ids.has(c.auction.domainFallback.categoryId)) {
    problems.push(`auction: domainFallback.categoryId "${c.auction.domainFallback.categoryId}" is not a category id`);
  }
  for (const s of c.taxonomy.sensitiveCategories) {
    if (!known(s)) problems.push(`taxonomy: sensitive category "${s}" is not a category`);
  }

  const campaignIds = new Set<string>();
  for (const camp of c.campaigns) {
    if (campaignIds.has(camp.id)) problems.push(`campaigns: duplicate id "${camp.id}"`);
    campaignIds.add(camp.id);
    const { categoriesInclude, categoriesExclude } = camp.targeting;
    for (const ref of [...categoriesInclude, ...categoriesExclude]) {
      if (!known(ref)) problems.push(`campaigns: "${camp.id}" references unknown category "${ref}"`);
    }
  }

  // Deal ids are hashes of their rules, so a stale id would silently never match.
  const seedIds = new Map(c.deals.seedDeals.map((d) => [dealId(d.rules), d.name]));
  for (const deal of c.deals.seedDeals) {
    for (const ref of deal.rules.categories) {
      if (!known(ref)) problems.push(`deals: "${deal.name}" references unknown category "${ref}"`);
    }
  }
  for (const tier1 of Object.keys(c.deals.brief.tier1Aliases)) {
    if (!tier1s.has(tier1)) problems.push(`deals: brief.tier1Aliases has unknown tier1 "${tier1}"`);
  }
  for (const geo of Object.keys(c.deals.brief.geoNames)) {
    if (!(geo in c.deals.geoShare)) problems.push(`deals: brief.geoNames has "${geo}", which is not in geoShare`);
  }
  for (const camp of c.campaigns) {
    for (const id of camp.dealIds ?? []) {
      if (!seedIds.has(id)) {
        const ids = [...seedIds].map(([sid, name]) => `${sid} (${name})`).join(", ");
        problems.push(`campaigns: "${camp.id}" lists unknown deal "${id}". Seed deal ids: ${ids || "none"}`);
      }
    }
  }

  const { minImpressions, defaultImpressions, maxImpressions } = c.experiment;
  if (!(minImpressions <= defaultImpressions && defaultImpressions <= maxImpressions)) {
    problems.push(`experiment: need minImpressions <= defaultImpressions <= maxImpressions (got ${minImpressions}, ${defaultImpressions}, ${maxImpressions})`);
  }

  // The auction may make one remote cache read (D-020); it must fit inside the bid deadline.
  if (c.app.cache.remote.timeoutMs >= c.auction.tmaxMs) {
    problems.push(`app: cache.remote.timeoutMs (${c.app.cache.remote.timeoutMs}) must be below auction tmaxMs (${c.auction.tmaxMs})`);
  }

  for (const tier1 of Object.keys(c.auction.floors.byTier1)) {
    if (!tier1s.has(tier1)) problems.push(`auction: floor for unknown tier1 "${tier1}"`);
  }
  return problems;
}

export function parseConfig(raw: RawConfig): Config {
  const config: Config = {
    app: parseFile("app", AppConfigSchema, raw.app),
    taxonomy: parseFile("taxonomy", TaxonomyConfigSchema, raw.taxonomy),
    campaigns: parseFile("campaigns", CampaignsConfigSchema, raw.campaigns).campaigns,
    auction: parseFile("auction", AuctionConfigSchema, raw.auction),
    experiment: parseFile("experiment", ExperimentConfigSchema, raw.experiment),
    deals: parseFile("deals", DealsConfigSchema, raw.deals),
  };
  const problems = crossCheck(config);
  if (problems.length > 0) {
    throw new Error(`Inconsistent config:\n- ${problems.join("\n- ")}`);
  }
  return config;
}

export const rawConfig: RawConfig = {
  app: appJson,
  taxonomy: taxonomyJson,
  campaigns: campaignsJson,
  auction: auctionJson,
  experiment: experimentJson,
  deals: dealsJson,
};

// Parsed once at module load: any route or page that imports this fails the
// build when a config file is invalid, which is the point.
export const config: Config = parseConfig(rawConfig);
