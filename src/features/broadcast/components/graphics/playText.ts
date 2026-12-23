import type { PitchEvent } from "@feat/gameplay/context/playEvents";

export const PITCH_NAMES: Record<NonNullable<PitchEvent["pitchType"]>, string> = {
  fastball: "Fastball",
  sinker: "Sinker",
  cutter: "Cutter",
  curveball: "Curveball",
  slider: "Slider",
  changeup: "Changeup",
  splitter: "Splitter",
};

export const OUTCOME_TEXT: Record<Exclude<PitchEvent["outcome"], "in_play">, string> = {
  ball: "Ball",
  called_strike: "Called strike",
  swinging_strike: "Swinging strike",
  foul: "Foul",
  intentional_walk: "Intentional walk",
};

const RESULT_TEXT: Record<NonNullable<PitchEvent["result"]>, string> = {
  single: "Single",
  double: "Double",
  triple: "Triple",
  homerun: "Home run",
  ground_out: "Ground out",
  fielders_choice: "Fielder's choice",
  reached_on_error: "Reached on an error",
  double_play: "Double play",
  fly_out: "Fly out",
  sacrifice_fly: "Sacrifice fly",
  pop_out: "Pop out",
  line_out: "Line out",
  sacrifice_bunt: "Sacrifice bunt",
  bunt_out: "Bunt out",
  walk: "Walk",
  strikeout: "Strikeout",
};

/** What to call a finished turn at bat. A hit batter counts as a walk in the game's own books. */
export const resultText = ({
  result,
  recorded,
}: Pick<PitchEvent, "result" | "recorded">): string =>
  recorded?.call === "hitBatter" ? "Hit by pitch" : RESULT_TEXT[result!];

export const homeRunTitle = (runs: number): string => {
  if (runs === 4) return "Grand slam";
  if (runs === 1) return "Solo home run";
  return `${runs}-run home run`;
};
