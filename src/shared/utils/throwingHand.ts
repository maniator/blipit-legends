import type { Handedness } from "@feat/gameplay/context/playerTypes";

/** A switch hitter without a recorded arm defaults to throwing right. */
export const throwingHand = (bats: Handedness | undefined, recorded?: "L" | "R"): "L" | "R" =>
  recorded ?? (bats === "L" ? "L" : "R");
