// What the prototype assumes, stated plainly so no number is mistaken for a result.
export const assumptions: string[] = [
  "All sample pages, publishers, advertisers and campaigns are fictional, written for this project.",
  "Experiment numbers, reach and auction timings are simulated from config/*.json, not measured.",
  "Page labels are computed ahead of time, once per URL. The auction only reads them; it never classifies.",
  "A URL nobody has analyzed gets a vague, cautious domain-level label until it is classified.",
  "No user data of any kind: no cookies, IDs or profiles. Sensitive topics are flagged, never used to target people.",
  "Categories use internal ids; mapping to official IAB Tech Lab codes is left for a real build.",
  "Auctions are first price, with deal bids taking priority over open bids, as configured.",
  "Without an AI key the built-in classifier and pre-computed samples are used, and every screen still works.",
];
