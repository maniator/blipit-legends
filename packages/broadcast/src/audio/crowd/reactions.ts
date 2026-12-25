import type { CrowdReaction } from "@blipit/scene3d/timeline/types";

import type { ClipName } from "../clips";

interface CrowdVoice {
  takes: readonly ClipName[];
  gain: number;
  section: "home" | "visitors";
}

export interface ReactionPlan {
  voices: CrowdVoice[];
  /** 0–1: how much the general hum rises and lingers afterward. */
  lift: number;
}

const TAKES = {
  cheer: ["cheer_1", "cheer_2", "cheer_3"],
  roar: ["roar_1", "roar_2"],
  applause: ["applause_1", "applause_2"],
  groan: ["groan_1", "groan_2"],
  gasp: ["gasp_1", "gasp_2"],
  boo: ["boo_1", "boo_2"],
  anticipate: ["anticipate_1"],
} as const satisfies Record<string, readonly ClipName[]>;

/** Visiting fans travel, but not many of them. */
const VISITORS = 0.24;

const CELEBRATIONS = new Set<CrowdReaction>(["cheer", "roar", "applause"]);
const DISAPPOINTMENTS = new Set<CrowdReaction>(["groan", "boo"]);

/** Intensity 0 is a few hands, 1 the whole park on its feet. */
const loudness = (intensity: number): number => 0.2 + 0.8 * Math.max(0, Math.min(1, intensity));

/** Who makes which sound. `favors` is the side that benefited: 1 home, 0 visitors. */
export const planReaction = (
  reaction: CrowdReaction,
  intensity: number,
  favors: 0 | 1 | null,
): ReactionPlan => {
  const gain = loudness(intensity);
  if (reaction === "murmur") return { voices: [], lift: 0.25 * intensity };
  if (reaction === "stretch") {
    return {
      voices: [
        { takes: TAKES.applause, gain, section: "home" },
        { takes: TAKES.cheer, gain: gain * 0.5, section: "home" },
      ],
      lift: 0.6,
    };
  }
  const takes = TAKES[reaction];
  if (CELEBRATIONS.has(reaction) && favors === 0) {
    // The visitors' corner erupts while the house deflates.
    const voices: CrowdVoice[] = [{ takes, gain: gain * VISITORS, section: "visitors" }];
    if (reaction !== "applause") {
      voices.push({ takes: TAKES.groan, gain: gain * 0.6, section: "home" });
    }
    return { voices, lift: 0 };
  }
  if (DISAPPOINTMENTS.has(reaction) && favors === 1) {
    return { voices: [{ takes, gain: gain * VISITORS, section: "visitors" }], lift: 0 };
  }
  const celebrating = CELEBRATIONS.has(reaction);
  return {
    voices: [{ takes, gain, section: "home" }],
    lift: celebrating || reaction === "anticipate" ? intensity : 0.2 * intensity,
  };
};
