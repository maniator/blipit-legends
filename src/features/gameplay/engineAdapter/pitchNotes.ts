import { advance, type Game, type Phase } from "@blipit/engine";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import type { PitchNote } from "@feat/gameplay/context/newEngine";

import type { Play } from "./play";
import { nameOf } from "./teams";

export type NextSwing = Extract<Phase, { at: "plate" }>["swing"];

const MILES_PER_HOUR = 2.23694;
/** From a pause between two pitches to the plate takes fewer steps than this. */
const MOST_STEPS = 8;

/**
 * What the batter is going to do with the next pitch. The engine doesn't report it, but a game
 * always goes on the same way, so a copy that is thrown away can be asked.
 */
export const nextSwing = (game: Game): NextSwing | null => {
  let copy = game;
  for (let step = 0; step < MOST_STEPS; step++) {
    if (copy.phase.at === "plate") return copy.phase.swing;
    if (copy.open || copy.phase.at === "final") return null;
    copy = advance(copy, { until: "phase" }).game;
  }
  return null;
};

const swingOf = (swing: NextSwing | null, arrives: number): PitchNote["swing"] => {
  if (!swing?.swing) return null;
  if (swing.swing === "bunt") return { bunt: true };
  return { bunt: false, lateMs: Math.round((swing.at - arrives) * 1000), aim: swing.aim };
};

/** Null for an intentional walk, which has no pitch. */
export const pitchNote = (
  { pitch, call, over }: Play,
  before: State,
  swing: NextSwing | null,
): PitchNote | null => {
  if (!pitch) return null;
  const { flight } = pitch;
  const { launch } = over;
  return {
    pitchKey: before.pitchKey,
    batter: nameOf(before, over.batting, over.batter),
    pitch: flight.kind,
    milesPerHour: Math.round(flight.speed * MILES_PER_HOUR),
    seen: flight.seen,
    crossed: flight.spot,
    swing: swingOf(swing, flight.arrives),
    result: call ?? "inPlay",
    offTheBat: launch && {
      milesPerHour: Math.round(launch.speed * MILES_PER_HOUR),
      degreesUp: Math.round(launch.angle),
    },
  };
};
