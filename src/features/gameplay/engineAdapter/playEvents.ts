import type { EventOf } from "@blipit/engine";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import type { UnnumberedPlayEvent } from "@feat/gameplay/context/newEngine";
import type {
  BaseIndex,
  BattedResult,
  MoveDestination,
  PitchEvent,
  RecordedPitch,
  RunnerMove,
} from "@feat/gameplay/context/playEvents";

import { outcomeOf } from "./history";
import { contactOf, type Play, wasCaught } from "./play";

const HITS = {
  single: "single",
  double: "double",
  triple: "triple",
  homeRun: "homerun",
} as const;

const battedResult = (play: Play): BattedResult => {
  const { batter, outs, runs } = play.over.ruling;
  const contact = contactOf(play);
  if (batter && batter in HITS) return HITS[batter as keyof typeof HITS];
  if (wasCaught(play)) {
    if (contact === "bunt") return "bunt_out";
    if (contact === "pop_up") return "pop_out";
    if (batter === "sacrificeFly" || runs.length > 0) return "sacrifice_fly";
    return contact === "medium_fly" || contact === "deep_fly" ? "fly_out" : "line_out";
  }
  if (outs.length >= 2) return "double_play";
  if (batter === "sacrificeBunt") return "sacrifice_bunt";
  if (batter === "error") return "reached_on_error";
  if (batter === "fieldersChoice") return "fielders_choice";
  if (outs[0] && outs[0].id !== play.over.batter) return "fielders_choice";
  return contact === "bunt" ? "bunt_out" : "ground_out";
};

const resultOf = (play: Play): PitchEvent["result"] => {
  const { batter } = play.over.ruling;
  if (play.call === "inPlay") return battedResult(play);
  if (batter === "strikeout") return "strikeout";
  return batter === null ? null : "walk";
};

/** Where everyone who was on base, and the batter once their turn is over, ended up. */
const movesIn = (play: Play, before: State): RunnerMove[] => {
  const { ruling, batter } = play.over;
  const lastCatch = wasCaught(play) && before.outs + ruling.outs.length >= 3;
  const move = (id: string, from: RunnerMove["from"]): RunnerMove => {
    const out = ruling.outs.find((one) => one.id === id);
    if (out) {
      const at = out.at === null ? {} : { outAt: (out.at - 1) as BaseIndex | 3 };
      return { playerId: id, from, to: "out", ...at };
    }
    if (ruling.runs.some((run) => run.id === id)) return { playerId: id, from, to: "home" };
    // Nobody moves up on a catch that ends the half.
    const base = lastCatch ? -1 : ruling.bases.findIndex((runner) => runner?.id === id);
    const stays = from === "batter" ? 0 : from;
    return { playerId: id, from, to: (base < 0 ? stays : base) as MoveDestination };
  };
  const runners = ([2, 1, 0] as const).flatMap((from) => {
    const id = before.baseRunnerIds[from];
    return id ? [move(id, from)] : [];
  });
  return ruling.batter === null ? runners : [...runners, move(batter, "batter")];
};

const recordedPitch = ({
  pitch,
  call,
  swing,
  over,
  path,
  steps,
}: Play): RecordedPitch | undefined =>
  pitch && call && swing
    ? {
        flight: pitch.flight,
        call,
        swing: swing.answer,
        launch: over.launch,
        path,
        track: over.track,
        steps,
      }
    : undefined;

/**
 * One pitch as the 3D picture, the announcers and the sounds know it. A previous version has no steal
 * during a pitch, so a steal is told as an event of its own right after it.
 */
export const pitchEvents = (play: Play, before: State, after: State): UnnumberedPlayEvent[] => {
  const { over, pitch, bunt } = play;
  const { ruling, steal } = over;
  const { inning, atBat: battingTeam } = before;
  const endsHalf = inning !== after.inning || battingTeam !== after.atBat;
  const base = { inning, battingTeam, batterId: over.batter, pitcherId: over.pitcher };
  const outcome = outcomeOf(play);
  const moves = movesIn(play, before);
  const thrown = {
    ...base,
    kind: "pitch" as const,
    pitchType: pitch && !bunt ? pitch.flight.kind : null,
    location: after.atBatPitches?.at(-1)?.location ?? null,
    outcome,
    swung: !bunt && (outcome === "swinging_strike" || outcome === "foul" || outcome === "in_play"),
    contact: play.call === "inPlay" ? contactOf(play) : null,
    result: resultOf(play),
    recorded: recordedPitch(play),
  };
  // A run scores on a steal only when the ball gets away too; that is told as one event, and so is
  // a third strike that got away, on which the hitter runs as well.
  const struckOut = ruling.outs.some(({ id }) => id === over.batter);
  const hitterRan =
    ruling.batter === "strikeout" &&
    !ruling.outs.some(({ id, how }) => id === over.batter && how === "strikeout");
  if (!steal || ruling.runs.length > 0 || hitterRan)
    return [
      {
        ...thrown,
        before,
        after,
        moves,
        outs: ruling.outs.length,
        runs: ruling.runs.length,
        endsHalf,
        endsGame: after.gameOver,
      },
    ];

  const pitchOuts = struckOut ? 1 : 0;
  const { batterIndex, pitchKey, atBatPitches, strikeoutLog, outLog, pitcherPitchCount } = after;
  const between: State = {
    ...before,
    ...{ batterIndex, pitchKey, atBatPitches, strikeoutLog, outLog, pitcherPitchCount },
    balls: ruling.count.balls,
    strikes: ruling.count.strikes,
    outs: Math.min(2, before.outs + pitchOuts),
  };
  const onBase = moves.filter(({ from }) => from !== "batter");
  const held = onBase.map(({ playerId, from }) => ({ playerId, from, to: from as BaseIndex }));
  return [
    {
      ...thrown,
      // Everybody's way belongs to the steal.
      recorded: thrown.recorded && { ...thrown.recorded, track: null, steps: [] },
      before,
      after: between,
      moves: [...held, ...moves.filter(({ from }) => from === "batter")],
      outs: pitchOuts,
      runs: 0,
      endsHalf: false,
      endsGame: false,
    },
    {
      ...base,
      kind: "steal",
      before: between,
      after,
      success: steal.safe,
      recorded: thrown.recorded,
      moves: onBase,
      outs: ruling.outs.length - pitchOuts,
      runs: 0,
      endsHalf,
      endsGame: after.gameOver,
    },
  ];
};

export const changeEvent = (
  { side, as, in: inId, out: outId }: EventOf<"changed">,
  before: State,
  after: State,
): UnnumberedPlayEvent => {
  const change = {
    before,
    after,
    inning: before.inning,
    battingTeam: before.atBat,
    team: side,
    inId,
    outId,
  };
  if (as === "pitch") return { ...change, kind: "pitching_change" };
  if (as !== "run") return { ...change, kind: "pinch_hitter" };
  return {
    ...change,
    kind: "pinch_runner",
    base: before.baseRunnerIds.indexOf(outId) as BaseIndex,
  };
};

export const shiftEvent = (before: State, after: State): UnnumberedPlayEvent => ({
  kind: "defensive_shift",
  before,
  after,
  inning: before.inning,
  battingTeam: before.atBat,
  team: before.atBat === 0 ? 1 : 0,
  on: after.defensiveShift,
});
