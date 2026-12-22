import { cosmeticFor } from "@feat/broadcast/timeline/cosmetic";
import { significanceOf } from "@feat/broadcast/timeline/significance";
import type { CrowdReaction, OrganPiece } from "@feat/broadcast/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PitchEvent, PlayEvent, StealEvent } from "@feat/gameplay/context/playEvents";

/** What the park answers a play with in the Classic view, where plays have no length of their own. */
export interface ClassicCues {
  crowd: { reaction: CrowdReaction; intensity: number; favors: 0 | 1 | null } | null;
  organ: ClassicTune | null;
}

export interface ClassicTune {
  piece: OrganPiece;
  maxDuration: number;
  /** Plays to its end even if the game goes on meanwhile. */
  holds?: boolean;
}

export interface ClassicPace {
  /** Milliseconds between pitches. */
  speed: number;
  /** The side the user manages, or null when only watching. */
  managedTeam: 0 | 1 | null;
}

const HOME = 1;
const SILENCE: ClassicCues = { crowd: null, organ: null };
/** Faster than this, plays follow each other too quickly for anything but the big moments. */
const UNHURRIED = 400;
const STRETCH_SECONDS = 26;
/** How often the organist joins in when a rally, or a new home hitter, gives a reason to. */
const JOINS_IN = { rally: 0.6, hitter: 0.5 };

const stretches = ({ before }: PlayEvent): boolean => before.inning === 7 && before.atBat === 0;

/** The home side bats with somebody in scoring position and the game within reach. */
export const isRally = ({ atBat, baseLayout, score, gameOver }: State): boolean =>
  !gameOver &&
  atBat === HOME &&
  Boolean(baseLayout[1] || baseLayout[2]) &&
  score[0] - score[1] <= 4 &&
  score[1] - score[0] <= 3;

/** Whether it went well for the side at bat. A run is worth an out. */
const good = (event: PitchEvent | StealEvent): boolean =>
  event.kind === "steal"
    ? event.success
    : event.runs > 0 || (event.outs === 0 && event.result !== null);

const crowdFor = (event: PitchEvent | StealEvent): ClassicCues["crowd"] => {
  if (event.kind === "pitch" && !event.result) return null;
  const big = significanceOf(event);
  const defense = (1 - event.battingTeam) as 0 | 1;
  return {
    reaction: big > 0.65 ? "roar" : big > 0.2 ? "cheer" : "applause",
    intensity: Math.max(0.3, big),
    favors: good(event) ? event.battingTeam : defense,
  };
};

const finalTune = ({ after }: PlayEvent, managedTeam: 0 | 1 | null): ClassicTune => {
  const winner = after.score[HOME] > after.score[0] ? HOME : 0;
  const glad = winner === (managedTeam ?? HOME);
  return { piece: glad ? "victory" : "postgame", maxDuration: 16, holds: true };
};

/** Between plays, for a reason only: a rally, or a hitter of the home side on the way up. */
const betweenPlays = (event: PitchEvent | StealEvent): ClassicTune | null => {
  const { after, seq } = event;
  const decided = event.kind === "steal" || event.result !== null;
  if (!decided || after.atBat !== HOME) return null;
  const taste = cosmeticFor(`organ:${after.gameInstanceId ?? ""}:${seq}`);
  if (isRally(after)) {
    if (!taste.chance(JOINS_IN.rally)) return null;
    return { piece: taste.pick(["charge", "clap"]), maxDuration: 7 };
  }
  return taste.chance(JOINS_IN.hitter) ? { piece: "at_bat", maxDuration: 6 } : null;
};

const organFor = (
  event: PitchEvent | StealEvent,
  { speed, managedTeam }: ClassicPace,
): ClassicTune | null => {
  if (event.endsGame) return finalTune(event, managedTeam);
  if (event.endsHalf && stretches(event))
    return { piece: "stretch", maxDuration: STRETCH_SECONDS, holds: true };
  // The organist plays for the home side only.
  const pleased = (good(event) ? event.battingTeam : 1 - event.battingTeam) === HOME;
  if (event.kind === "pitch" && event.result === "homerun" && pleased)
    return { piece: "homerun", maxDuration: 12, holds: true };
  if (speed < UNHURRIED) return null;
  if (event.endsHalf) return { piece: "half_inning", maxDuration: 10 };
  if (event.kind === "pitch" && pleased) {
    if (event.runs > 0) return { piece: "run", maxDuration: 6 };
    if (event.result === "strikeout") return { piece: "strikeout", maxDuration: 4 };
  }
  return betweenPlays(event);
};

export const classicCues = (event: PlayEvent, pace: ClassicPace): ClassicCues => {
  if (pace.speed <= 0 || (event.kind !== "pitch" && event.kind !== "steal")) return SILENCE;
  return { crowd: crowdFor(event), organ: organFor(event, pace) };
};
