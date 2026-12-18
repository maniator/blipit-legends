import type { BOOTH_CLIPS } from "./voiceIndex";

/** Directed takes shared by Studio and both installed booths. The words
 * here are the spoken copy, independent of punctuation in a render prompt. */
export const performanceText = {
  caughtBig: "He got him looking!",
  swingingBig: "He struck him out!",
  deepFlight: "Hit high and deep!",
  deepLeft: "Deep to left!",
  deepRight: "Deep to right!",
  deepCenter: "Deep to center!",
  gone: "Gone!",
  bigHomer: "That ball is gone!",
  grandSlam: "A grand slam!",
  walkOff: "They win it!",
  walkOffHomer: "Gone! They win it!",
  greatCatch: "What a catch!",
  tieGame: "We're tied!",
  leadChange: "They take the lead!",
  justShort: "Oh, just short.",
  stealSafe: "He's safe!",
  caughtStealing: "They got him!",
  // The two short reactions belong to the color commentator.
  disbelief: "Oh, my!",
  disappointment: "Oh, so close.",
} as const satisfies Partial<Record<keyof typeof BOOTH_CLIPS, string>>;

export type PerformanceClip = keyof typeof performanceText;

export function isPerformance(clip?: string): clip is PerformanceClip {
  return clip !== undefined && Object.hasOwn(performanceText, clip);
}
