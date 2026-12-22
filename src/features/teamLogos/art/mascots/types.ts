import type { Pen } from "./pen/Pen";

/** What differs between two teams with the same mascot. */
export interface Look {
  /** The team's initial for caps and badges, or "". */
  letter: string;
  /** A number from 0 up to 1, always the same for the same team and topic. */
  chance: (topic: string) => number;
  /** One of the choices, always the same for the same team and topic. */
  pick: <Choice>(topic: string, choices: readonly Choice[]) => Choice;
}

/** Draws a whole mascot. */
export type Drawing = (pen: Pen, look: Look) => void;
