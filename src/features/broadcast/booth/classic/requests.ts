import type { BoothRequest } from "@feat/broadcast/booth/types";
import { directionOf } from "@feat/broadcast/timeline/toward";
import type { BattedDirection, BoothBeat } from "@feat/broadcast/timeline/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { battedBallOf } from "@feat/gameplay/context/playEvents";

/** `quick` is for the Fast speed: only the call of a play, and only a short one. */
export type ClassicPace = "full" | "quick";

/** Seconds each part of a play may take. Classic has no picture to keep up with, only a listener. */
const SECONDS = { contact: 3, result: 5, matchup: 5, half_break: 7, final: 14 } as const;
const QUICK_SECONDS = 2.6;

const ballOf = (event: PitchEvent): BattedDirection | undefined => {
  const ball = battedBallOf(event);
  return ball
    ? { toward: directionOf((ball.angle * Math.PI) / 180), fielder: ball.fielder?.position ?? null }
    : undefined;
};

const request = (
  beat: BoothBeat,
  event: PlayEvent,
  { presented, available }: { presented: State; available: number },
): BoothRequest => ({ beat, event, presented, available, style: "radio", significance: 0 });

/** The first words of a game, or of the part of it that is left to play. */
export const openingRequests = (event: PlayEvent): BoothRequest[] => {
  const { after } = event;
  if (after.gameOver) return [];
  const underway = after.inning > 1 || after.atBat === 1 || after.outs > 0 || after.pitchKey > 0;
  const beats: BoothBeat[] = underway ? ["welcome"] : ["welcome", "matchup"];
  return beats.map((beat) => request(beat, event, { presented: after, available: 8 }));
};

/** What there is to say once this has happened, in order. */
export const classicRequests = (event: PlayEvent, pace: ClassicPace): BoothRequest[] => {
  const { before, after } = event;
  const quick = pace === "quick";
  const ball = event.kind === "pitch" ? ballOf(event) : undefined;
  const at = (beat: keyof typeof SECONDS, presented: State = after): BoothRequest => ({
    ...request(beat, event, { presented, available: quick ? QUICK_SECONDS : SECONDS[beat] }),
    // The play has just told how many are out, which on the radio is said again with every hitter.
    ...(beat === "matchup" && { style: "television" }),
    ...(ball && { ball }),
  });
  if (event.kind !== "pitch" && event.kind !== "steal") return quick ? [] : [at("result")];

  const isPlay = event.kind === "steal" || event.result !== null;
  if (quick) return isPlay ? [at("result")] : [];
  const setsUp = event.kind === "steal" || (event.contact !== null && event.result !== null);
  const calls = setsUp ? [at("contact", before), at("result")] : [at("result")];
  if (event.endsGame) return [...calls, at("final")];
  if (event.endsHalf) return [...calls, at("half_break"), at("matchup")];
  // A runner thrown out leaves the same hitter at the plate.
  return event.kind === "pitch" && isPlay ? [...calls, at("matchup")] : calls;
};
