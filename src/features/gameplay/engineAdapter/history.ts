import type { BatterResult, EventOf } from "@blipit/engine";
import type { ErrorEntry, PlayLogEntry, StrikeoutEntry } from "@feat/gameplay/context/gameLogTypes";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  resolveEffectiveBatterSide,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import { createPitcherLogEntry, pushPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import type { PitchRecord, RecordedPitchOutcome } from "@feat/gameplay/context/pitchLocation";
import { Hit } from "@shared/constants/hitTypes";

import { battedIn, milesPerHour, mistakeOf, type Play, positionOf, wasInAir } from "./play";
import { nameOf, type Side } from "./teams";

const REACHED: Partial<Record<BatterResult, Hit>> = {
  single: Hit.Single,
  double: Hit.Double,
  triple: Hit.Triple,
  homeRun: Hit.Homerun,
  walk: Hit.Walk,
  intentionalWalk: Hit.Walk,
};

export const hitOf = (result: BatterResult | null): Hit | undefined =>
  result === null ? undefined : REACHED[result];

const OUTCOMES: Record<NonNullable<Play["call"]>, RecordedPitchOutcome> = {
  ball: "ball",
  hitBatter: "ball",
  calledStrike: "called_strike",
  swingingStrike: "swinging_strike",
  foul: "foul",
  inPlay: "in_play",
};
export const outcomeOf = ({ call }: Play): RecordedPitchOutcome =>
  call ? OUTCOMES[call] : "intentional_walk";

const withSide = <T>(pair: [T, T], side: Side, value: T): [T, T] =>
  side === 0 ? [value, pair[1]] : [pair[0], value];

/** An intentional walk is recorded far outside, on the side away from the batter. */
const WALKED_AT = { x: 3, y: 0.5 };
const toHundredths = (n: number): number => Math.round(n * 100) / 100;

export const pitchRecord = (view: State, play: Play): PitchRecord => {
  const { over, pitch, bunt } = play;
  const pitching = (1 - over.batting) as Side;
  const pitcherHand = resolvePitcherHandedness(
    view.handednessByTeam[pitching][over.pitcher],
    over.pitcher,
  );
  const batterSide = resolveEffectiveBatterSide(
    resolvePlayerHandedness(view.handednessByTeam[over.batting][over.batter], over.batter),
    pitcherHand,
  );
  const location = pitch
    ? { x: toHundredths(pitch.flight.spot.x), y: toHundredths(pitch.flight.spot.y) }
    : { ...WALKED_AT, x: batterSide === "R" ? WALKED_AT.x : -WALKED_AT.x };
  return {
    pitchKey: view.pitchKey,
    batterId: over.batter,
    pitcherId: over.pitcher,
    batterSide,
    pitcherHand,
    pitchType: pitch && !bunt ? pitch.flight.kind : null,
    outcome: outcomeOf(play),
    bunt,
    balls: view.balls,
    strikes: view.strikes,
    location,
    ...(pitch && {
      reading: { pitch: pitch.flight.kind, milesPerHour: milesPerHour(pitch.flight.speed) },
    }),
  };
};

/** The errors of one play, as the scoreboard counts them. */
const errorsIn = (view: State, play: Play): ErrorEntry[] =>
  play.over.errors.map((id) => {
    const dropped = wasInAir(play) ? "drop" : "bobble";
    return {
      inning: view.inning,
      team: (1 - play.over.batting) as Side,
      playerId: id,
      position: positionOf(view, play, id),
      kind: mistakeOf(play, id) === "throw" ? "throw" : dropped,
    };
  });

/** Writes one play into the lists that the stats, the play-by-play and the box score read. */
export const recordPlay = (view: State, play: Play): State => {
  const { batting, batter, pitcher, ruling } = play.over;
  const result = ruling.batter;
  const pitching = (1 - batting) as Side;
  const batterNum = view.batterIndex[batting] + 1;
  const hit = hitOf(result);
  const rbi = battedIn(play);
  const entry: StrikeoutEntry = { team: batting, batterNum, playerId: batter };

  const next: State = { ...view, hitType: hit };
  if (hit !== undefined) {
    const reached: PlayLogEntry = {
      ...entry,
      inning: view.inning,
      half: batting,
      batterName: nameOf(view, batting, batter),
      event: hit,
      runs: ruling.runs.length,
      rbi,
    };
    next.playLog = [...view.playLog, reached];
  } else if (result !== null) {
    const other: StrikeoutEntry = {
      ...entry,
      ...(result === "sacrificeFly" && { isSacFly: true }),
      ...((result === "sacrificeBunt" || result === "hitByPitch") && { noAtBat: true }),
      ...(result === "error" && { reachedOnError: true }),
      ...((rbi > 0 || result === "sacrificeFly") && { rbi }),
    };
    next.outLog = [...view.outLog, other];
    if (result === "strikeout") next.strikeoutLog = [...view.strikeoutLog, entry];
  }

  next.errorLog = [...view.errorLog, ...errorsIn(view, play)];

  const isCaught = view.score[batting] + ruling.runs.length >= view.score[pitching];
  const pitchers = view.pitcherGameLog[pitching].map((line) => {
    // A run counts against whoever let the runner on, even after leaving.
    const runs = ruling.runs.filter((run) => run.pitcher === line.pitcherId);
    const unearned = runs.filter((run) => !run.earned).length;
    const charged = {
      ...line,
      runsAllowed: line.runsAllowed + runs.length,
      unearnedRuns: (line.unearnedRuns ?? 0) + unearned,
    };
    if (line.pitcherId !== pitcher) return charged;
    const one = (yes: boolean) => (yes ? 1 : 0);
    return {
      ...charged,
      outsPitched: line.outsPitched + ruling.outs.length,
      battersFaced: line.battersFaced + one(result !== null),
      pitchesThrown: line.pitchesThrown + one(play.pitch !== null),
      hitsAllowed: line.hitsAllowed + one(hit !== undefined && hit !== Hit.Walk),
      walksAllowed: line.walksAllowed + one(hit === Hit.Walk),
      strikeoutsRecorded: line.strikeoutsRecorded + one(result === "strikeout"),
      homersAllowed: line.homersAllowed + one(hit === Hit.Homerun),
      // A game from before this was kept goes on without it.
      ...(line.gaveUpLead !== undefined && { gaveUpLead: line.gaveUpLead || isCaught }),
    };
  });
  next.pitcherGameLog = withSide(view.pitcherGameLog, pitching, pitchers);

  const startsAtBat = view.balls === 0 && view.strikes === 0;
  next.atBatPitches = [...(startsAtBat ? [] : (view.atBatPitches ?? [])), pitchRecord(view, play)];
  next.pitchKey = view.pitchKey + 1;
  return next;
};

/** One player in for another. The engine's own numbers are read again after every step. */
export const recordChange = (view: State, change: EventOf<"changed">): State => {
  const { side, out, in: on, as, stays } = change;
  const swap = (id: string) => (id === out ? on : id);
  const next: State = { ...view };
  if (!stays) {
    next.lineupOrder = withSide(view.lineupOrder, side, view.lineupOrder[side].map(swap));
    next.substitutedOut = withSide(view.substitutedOut, side, [...view.substitutedOut[side], out]);
    if (view.atBat === side)
      next.baseRunnerIds = view.baseRunnerIds.map((id) => id && swap(id)) as State["baseRunnerIds"];
  }
  if (as !== "pitch") {
    const bench = view.rosterBench[side].filter((id) => id !== on);
    next.rosterBench = withSide(view.rosterBench, side, [...bench, out]);
    return next;
  }
  const idx = view.rosterPitchers[side].indexOf(on);
  next.activePitcherIdx = withSide(view.activePitcherIdx, side, idx);
  next.pitcherPitchCount = withSide(view.pitcherPitchCount, side, 0);
  next.pitcherBattersFaced = withSide(view.pitcherBattersFaced, side, 0);
  next.pitcherGameLog = pushPitcherLogEntry(view.pitcherGameLog, side, {
    ...createPitcherLogEntry(side, on, view),
    gaveUpLead: false,
    runnersOnEntry: view.baseRunnerIds.filter(Boolean).length,
  });
  return next;
};
