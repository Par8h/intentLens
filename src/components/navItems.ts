export type NavItem = { href: string; label: string; summary: string };

export const navItems: NavItem[] = [
  { href: "/", label: "Overview", summary: "The thesis and a guided four-step demo." },
  { href: "/analyze", label: "Analyze", summary: "Label a page: topic, intent, sentiment, suitability, quality." },
  { href: "/auction", label: "Auction", summary: "See how page context changes which ad wins and at what price." },
  { href: "/deals", label: "Deals", summary: "Package context rules into a curated deal a buyer can target." },
  { href: "/experiment", label: "Experiment", summary: "A seeded holdout test of contextual vs control (simulated)." },
  { href: "/how-it-works", label: "How it works", summary: "Architecture, latency budget, cost tiers and rollout plan." },
];
