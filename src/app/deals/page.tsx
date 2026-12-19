import type { Metadata } from "next";
import { DealBuilder } from "@/components/deals/DealBuilder";
import type { CategoryGroup } from "@/components/deals/types";
import { config } from "@/lib/config";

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
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-slate-900">Deal builder</h1>
        <p className="max-w-3xl text-slate-600">
          Package pages into a private-marketplace deal by what they are about, how close readers are to buying, and how
          safe they are for brands. The deal ID, floor and matching pages update as you change the rules; reach is simulated
          from the sample pages.
        </p>
      </header>
      <DealBuilder
        groups={categoryGroups()}
        geos={geos}
        seedRules={seed?.rules ?? { categories: [], intentStages: [], maxSuitability: "low_risk", geo: [] }}
        seedName={seed?.name ?? ""}
      />
    </section>
  );
}
