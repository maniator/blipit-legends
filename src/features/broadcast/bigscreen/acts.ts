import { clamp } from "./ease";

/** Fades a length in seconds from a very short show to one with all the time it wants. */
const stretch = (duration: number, brief: number, usual: number, full: number): number =>
  duration < 9
    ? brief + (usual - brief) * clamp((duration - 4) / 5)
    : usual + (full - usual) * clamp((duration - 9) / 9);

/** When each part of the derby starts, in seconds. */
export interface DerbyActs {
  /** The runners are on the line; before this is the title card. */
  line: number;
  start: number;
  finish: number;
  winner: number;
}

export const derbyActs = (duration: number): DerbyActs => {
  const line = stretch(duration, 0.5, 1.8, 3.2);
  const winner = duration - stretch(duration, 1, 2.2, 4.2);
  return {
    line,
    start: line + stretch(duration, 0.2, 0.7, 1.4),
    finish: winner - stretch(duration, 0.35, 0.8, 1.3),
    winner,
  };
};

/** When each part of the ball game starts, in seconds. */
export interface CapsActs {
  /** The caps are on show; before this is the title card, which a short show skips. */
  show: number;
  shuffle: number;
  guess: number;
  reveal: number;
}

export const capsActs = (duration: number): CapsActs => {
  const show = stretch(duration, 0, 1.4, 2.8);
  const reveal = duration - stretch(duration, 1, 2.2, 4.4);
  return {
    show,
    shuffle: show + stretch(duration, 0.8, 1.5, 2.6),
    guess: reveal - stretch(duration, 0.5, 1.4, 3),
    reveal,
  };
};
