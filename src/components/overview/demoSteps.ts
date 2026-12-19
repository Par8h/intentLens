// Pure content for the Overview's guided demo, so a test can check every link
// still points at a real sample. Figures come in as facts computed from config
// and fixtures at build time, never typed into the copy.

export type DemoFacts = {
  goaIntent: string;
  goaSuitability: string;
  newsSuitability: string;
  newsBlocked: boolean;
  ctxWinner: string;
  ctxPrice: string;
  ctxViaDeal: string | null;
  ctlWinner: string;
  ctlPrice: string;
  dealId: string;
  dealReach: string;
  experimentN: number;
  experimentSeed: number;
  ctrLift: string;
};

export type DemoStep = {
  n: number;
  title: string;
  href: string;
  cta: string;
  body: string;
  lookFor: string[];
  extra?: { href: string; label: string };
};

export const DEMO_SAMPLE = "goa-beach-stays";
export const NEWS_SAMPLE = "airline-emergency-landing";

export function demoSteps(f: DemoFacts): DemoStep[] {
  return [
    {
      n: 1,
      title: "Analyze a page",
      href: `/analyze?sample=${DEMO_SAMPLE}`,
      cta: "Open the Goa beach-stays page",
      body: "The page gets a label: topic, how close the reader is to buying, tone, brand suitability and quality.",
      lookFor: [
        `Intent is ${f.goaIntent.toLowerCase()}: how close the reader is to booking.`,
        `Suitability is ${f.goaSuitability.toLowerCase()}, with the reason shown.`,
        `Then open the airline incident story: ${f.newsSuitability.toLowerCase()}${f.newsBlocked ? "" : ", not blocked"}, with the reason.`,
      ],
      extra: { href: `/analyze?sample=${NEWS_SAMPLE}`, label: "Airline incident story" },
    },
    {
      n: 2,
      title: "See the auction",
      href: `/auction?sample=${DEMO_SAMPLE}`,
      cta: "Run the auction on the same page",
      body: "The same slot is auctioned twice: once with the page label in the bid request, once with only the domain.",
      lookFor: [
        `With context, ${f.ctxWinner} wins at ${f.ctxPrice} CPM${f.ctxViaDeal ? ` through deal ${f.ctxViaDeal}` : ""}.`,
        `Without it, ${f.ctlWinner} wins at ${f.ctlPrice} CPM.`,
        "Every campaign shows why it could or could not bid.",
      ],
    },
    {
      n: 3,
      title: "Build a deal",
      href: "/deals",
      cta: "Open the deal builder",
      body: "Pages are packaged into a private-marketplace deal by topic, intent stage, suitability and country.",
      lookFor: [
        `The travel-intent deal has ID ${f.dealId}: the same rules always give the same ID.`,
        `Simulated reach is ${f.dealReach} impressions a day.`,
        "Change a rule and watch the matching pages and the ID change.",
      ],
    },
    {
      n: 4,
      title: "Read the results",
      href: `/experiment?n=${f.experimentN}&seed=${f.experimentSeed}`,
      cta: "Open the simulated experiment",
      body: "A seeded holdout test splits simulated impressions between contextual and control.",
      lookFor: [
        `Simulated CTR lift is ${f.ctrLift}, with 95% intervals on each arm.`,
        "Conversions are too rare at this size to test, and the screen says so.",
        "A real rollout would measure the same metrics live on a randomised holdout.",
      ],
    },
  ];
}
