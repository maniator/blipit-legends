import type { PlayKind } from "../model/types";
import type { Song } from "./repertoire";
import type { Selection } from "./score";

export interface MusicCue extends Selection {
  /** Seconds from the musical downbeat, including a seek after an interruption. */
  elapsed: number;
  /** Classic inning breaks can check whether the booth still holds the mic. */
  speechPending?: () => boolean;
}

interface Situation {
  inning: number;
  atBat: 0 | 1;
  balls: number;
  strikes: number;
  score: readonly number[];
  gameOver: boolean;
  pitchKey: number;
  baseLayout?: readonly number[];
  players?: readonly { role: string; base?: number }[];
}

interface Result {
  kind: PlayKind;
  before: Situation;
  after: Situation;
}

function pressure(state: Situation) {
  if (Math.abs(state.score[0] - state.score[1]) > 2 || state.strikes !== 2) return false;
  const threat =
    state.baseLayout?.[1] ||
    state.baseLayout?.[2] ||
    state.players?.some((p) => p.role === "runner" && (p.base === 2 || p.base === 3));
  return Boolean(state.balls === 3 || state.inning >= 7 || threat);
}

/** Call only after the result has been presented. The same typed facts work
 * for a Classic simulation event and its projected 3D play. */
export function afterPlay({ kind, before, after }: Result): Song | undefined {
  if (after.gameOver) return after.score[1] > after.score[0] ? "victory" : "closing";
  if (before.inning !== after.inning || before.atBat !== after.atBat)
    return before.inning === 7 && before.atBat === 0 && after.inning === 7 && after.atBat === 1
      ? "stretch"
      : "break";
  const home = before.atBat === 1;
  if (after.score[before.atBat] > before.score[before.atBat] || kind === "home-run")
    return home ? (kind === "home-run" ? "homer" : "run") : undefined;
  switch (kind) {
    case "strikeout":
      return home ? undefined : "strikeout";
    case "double-play":
    case "caught-stealing":
      return home ? undefined : "defense";
    case "ball":
    case "called-strike":
    case "swinging-strike":
    case "foul":
      return pressure(after) && !pressure(before) ? "tension" : undefined;
    case "single":
    case "double":
    case "triple":
    case "groundout":
    case "flyout":
    case "fielder-choice":
    case "walk":
      // Visiting hitters get less of the home organist. Leave some air.
      return home || after.pitchKey % 3 === 0 ? "entrance" : undefined;
  }
}

interface Window extends Selection {
  /** Whole transition length in seconds, independent of internal camera cuts. */
  duration: number;
}

export function transitionMusic(
  { duration, song, key, park }: Window,
  progress: number,
): MusicCue | undefined {
  if (progress >= 1 || progress < 0 || duration <= 0) return;
  // This cue is issued only after the first stadium draw succeeds.
  // Start the organ then, even if the GPU stalls on the next frame.
  if (song === "opening") return { key, park, song, elapsed: duration * progress };
  const start =
    song === "stretch"
      ? (duration - 9.648) / 2
      : song === "break"
        ? duration * 0.38 - 1.8
        : song === "entrance"
          ? 0.25
          : song === "closing"
            ? 0.83
            : 0.12;
  const elapsed = duration * progress - Math.max(0, start);
  if (elapsed >= 0) return { key, park, song, elapsed };
}
