import type { Figure } from "./drawFigure";
import { ball, bat, plate } from "./foods/baseball";
import type { Food } from "./foods/types";
import type { Mood } from "./parts/eyes";
import type { MouthKind } from "./parts/mouths";
import type { Palette } from "./pen/palette";
import { catcher, pitcher, slugger } from "./poses/ballplayers";
import type { Pose } from "./poses/types";
import type { Look } from "./types";

// A choice listed twice or more comes up more often.
const ITEMS: readonly Food[] = [ball, ball, ball, plate, bat];
const PLAYER_POSES: readonly Pose[] = [slugger, pitcher, catcher, slugger];
const MOODS: readonly Mood[] = ["mad", "sly", "wide", "wink", "odd", "up", "mad"];
const MOUTHS: readonly MouthKind[] = ["grin", "grit", "smirk", "fang", "tongue", "open", "nibble"];

const capColors = (chance: number, { main, accent, cream }: Palette) => {
  if (chance <= 0.45) return { crown: main, brim: accent };
  return { crown: chance < 0.75 && accent !== cream ? accent : cream, brim: main };
};

interface BaseballChoice {
  food?: Food;
  pose?: Pose;
}

/** A ball, plate or bat with a face, pose and cap that are the team's own. */
export const baseballFigure = (
  look: Look,
  colors: Palette,
  { food, pose }: BaseballChoice,
): Figure => {
  const choose = <Choice>(topic: string, choices: readonly Choice[]): Choice =>
    choices[Math.floor(look.chance(topic) * choices.length)];
  return {
    food: food ?? choose("body", ITEMS),
    pose: pose ?? choose("pose", PLAYER_POSES),
    mood: choose("eyes", MOODS),
    mouth: choose("mouth", MOUTHS),
    freckles: look.chance("extra") < 0.4,
    ...capColors(look.chance("cap"), colors),
  };
};
