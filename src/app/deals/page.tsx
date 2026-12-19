import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { DealBuilder } from "@/components/deals/DealBuilder";
import type { CategoryGroup } from "@/components/deals/types";
import { config } from "@/lib/config";
import { similarPagesBySample } from "@/pipeline/similarPages";
import { samplePages } from "@/pipeline/samples";

export const metadata: Metadata = { title: "Deal builder" };

function categoryGroups(): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const c of config.taxonomy.categories) {
    const g = groups.get(c.tier1) ?? { tier1: c.tier1, tier1Name: c.tier1Name, categories: [] };
    g.categories.push({ id: c.id, name: c.name });
    groups.set(c.tier1, g);
  }
  return [...groups.values()];
}

export default function Page() {
  // The builder opens on the first seed deal, so demo step 4 shows the ID the auction uses.
  const seed = config.deals.seedDeals[0];
  const geos = Object.entries(config.deals.geoShare).map(([code, share]) => ({ code, share }));
  return (
    <section className="space-y-6">
      <PageHeader title="Deal builder">
        <p>
          Package pages into a private-marketplace deal by what they are about, how close readers are to buying, and how
          safe they are for brands. The deal ID, floor and matching pages update as you change the rules; reach is simulated
          from the sample pages.
        </p>
      </PageHeader>
      <DealBuilder
        groups={categoryGroups()}
        geos={geos}
        seedRules={seed?.rules ?? { categories: [], intentStages: [], maxSuitability: "low_risk", geo: [] }}
        seedName={seed?.name ?? ""}
        // Start from the Goa page: its nearest neighbour is a medium-risk news story, which shows why similarity is not safety.
        pages={[...samplePages].sort((a, b) => Number(b.id === "goa-beach-stays") - Number(a.id === "goa-beach-stays")).map((s) => ({ sampleId: s.id, title: s.title }))}
        similar={similarPagesBySample()}
        minSimilarity={config.deals.similarity.minScore}
        briefMaxChars={config.deals.brief.maxChars}
      />
    </section>
  );
}
