import type { BattedDirection, BoothBeat } from "@blipit/scene3d/timeline/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import { battedBallOf } from "@feat/gameplay/context/playEvents";

import { prizeOf } from "../../timeline/celebration/party";
import { significanceOf } from "../../timeline/significance";
import { directionOf } from "../../timeline/toward";
import type { BoothRequest } from "../types";
import { sponsorOf } from "../writer/commercials";

/** `quick` is for the Fast speed: only the call of a play, and only a short one. */
export type ClassicPace = "full" | "quick";

/** Seconds each part of a play may take. Classic has no picture to keep up with, only a listener. */
const SECONDS = {
  contact: 3,
  result: 5,
  matchup: 5,
  stretch: 6,
  half_break: 10,
  /** With a commercial in it, so that the score and the next hitter are still told. */
  sponsored_break: 16,
  final: 14,
  /** After a series or a title, for what the two have saved up for it. */
  series_final: 24,
  /** Jim's turn: a word on a play, or some talk between two pitches. */
  aftermath: 6,
  between_pitches: 12,
} as const;
/** How much a play has to mean before there is more to say about it than the call. */
const WORTH_TALK = 0.25;
/** Who scored, and what that does to the score. */
const SCORING_SECONDS = 8;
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
): BoothRequest => ({
  beat,
  event,
  presented,
  available,
  style: "radio",
  significance: significanceOf(event),
});

/** The first words of a game, or of the part of it that is left to play. */
export const openingRequests = (event: PlayEvent): BoothRequest[] => {
  const { after } = event;
  if (after.gameOver) return [];
  const underway = after.inning > 1 || after.atBat === 1 || after.outs > 0 || after.pitchKey > 0;
  const beats: BoothBeat[] = underway ? ["welcome"] : ["welcome", "matchup"];
  return beats.map((beat) => request(beat, event, { presented: after, available: 8 }));
};

/** A liner that ends as a ground out would sound like two different plays. */
const isCalledOffTheBat = ({ contact, result }: PitchEvent): boolean =>
  contact !== null && result !== null && !(result === "ground_out" && contact === "line_drive");

/** Whether Jim gets a turn of his own. The calls of a run already make room for him. */
const hasReaction = (event: PitchEvent | StealEvent): boolean =>
  (event.kind === "steal" || event.result !== null) &&
  (event.runs === 0 || (event.kind === "pitch" && event.result === "homerun")) &&
  significanceOf(event) >= WORTH_TALK;

/** What there is to say once this has happened, in order. */
export const classicRequests = (event: PlayEvent, pace: ClassicPace): BoothRequest[] => {
  const { before, after } = event;
  const quick = pace === "quick";
  const ball = event.kind === "pitch" ? ballOf(event) : undefined;
  const at = (
    beat: BoothBeat & keyof typeof SECONDS,
    available: number = SECONDS[beat],
  ): BoothRequest => ({
    ...request(beat, event, { presented: beat === "contact" ? before : after, available }),
    // On the radio the number of outs is told with every hitter, also right after the play told it.
    // And there they talk between most pitches, where here the next one has to wait for it.
    ...((beat === "matchup" || beat === "between_pitches") && { style: "television" }),
    ...(ball && { ball }),
  });
  if (event.kind === "pinch_hitter") return quick ? [] : [at("result"), at("matchup")];
  if (event.kind !== "pitch" && event.kind !== "steal") return quick ? [] : [at("result")];

  const isPlay = event.kind === "steal" || event.result !== null;
  if (quick && !isPlay) return [];
  const { endsGame, endsHalf, runs } = event;
  // Nobody pitches any more, so there is time for the score on every speed.
  if (quick) return [at("result", QUICK_SECONDS), ...(endsGame ? [at("final")] : [])];

  const introduces = event.kind === "pitch" && isPlay && !endsHalf && !endsGame;
  const calls = [
    ...(event.kind === "steal" || isCalledOffTheBat(event) ? [at("contact")] : []),
    {
      ...at("result", runs > 0 ? SCORING_SECONDS : SECONDS.result),
      outsFollow: introduces && after.baseLayout.some(Boolean),
    },
    ...(hasReaction(event) ? [at("aftermath")] : []),
  ];
  if (endsGame) {
    return [...calls, at("final", SECONDS[prizeOf(event) === "game" ? "final" : "series_final"])];
  }
  // The break ends with who comes to bat.
  if (endsHalf) {
    const isStretch = after.inning === 7 && after.atBat === 1;
    return [
      ...calls,
      ...(isStretch ? [at("stretch")] : []),
      at("half_break", sponsorOf(after) ? SECONDS.sponsored_break : SECONDS.half_break),
    ];
  }
  // A runner thrown out leaves the same hitter at the plate.
  if (introduces) return [...calls, at("matchup")];
  return isPlay ? calls : [...calls, at("between_pitches")];
};
