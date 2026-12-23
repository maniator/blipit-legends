import type { Sponsor } from "@blipit/scene3d/timeline/commercials";

/**
 * The joke commercials: Walt reads, Jim asks, Walt answers. Each line is one recording. The
 * sponsors are made up, but for Verticopolis and Gumlark, which are ours.
 */
export const COMMERCIALS: Record<Sponsor, readonly [read: string, asks: string, answer: string]> = {
  whistlestop: [
    "Whistlestop Hot Dogs. Mustard encouraged.",
    "What about ketchup?",
    "They'll serve you. They won't look at you.",
  ],
  brightwater: [
    "Brightwater Plumbing. We answer the phone.",
    "Do they fix the pipes?",
    "One thing at a time, Jim.",
  ],
  kestrel: ["Kestrel Air. Three flights a day.", "Where to?", "They didn't say."],
  verticopolis: [
    "Verticopolis. Build a tower, one floor at a time.",
    "What if the elevator breaks?",
    "Then you hear from the tenants.",
  ],
  gumlark: ["Gumlark. They make games.", "Baseball games?", "You're sitting in one, Jim."],
  your_ad_here: ["This spot is for sale.", "What's in it now?", "Just us, Jim."],
};
