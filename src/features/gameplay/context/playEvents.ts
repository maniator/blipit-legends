import type {
  BallPath,
  Call,
  EventOf,
  Launch,
  PitchFlight,
  SwingAnswer,
  Track,
} from "@blipit/engine";
import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import { Hit } from "@shared/constants/hitTypes";
import { appLog } from "@shared/utils/logger";

import type { BattedBallRecord } from "./ballInPlay";
import type { GameAction, State } from "./gameStateTypes";
import type { PitchLocation } from "./pitchLocation";
import type { BattedBallType } from "./pitchSimulation";
import { resolveBatterPlayerId } from "./resolveBatterPlayerId";

/**
 * Structured, typed facts about what the simulator just did.
 *
 * Derived purely from `(before, action, after)` — never from play-by-play text — so
 * presentation layers (3D broadcast, booth, crowd, organ) can illustrate an outcome
 * without re-deciding it. Deriving events consumes no PRNG and changes no game state.
 */

/** 0–2 = first/second/third base. */
export type BaseIndex = 0 | 1 | 2;
export type MoveOrigin = "batter" | BaseIndex;
export type MoveDestination = BaseIndex | "home" | "out";

export interface RunnerMove {
  /** Null when the simulator does not know who the runner is (older saves, some bunts). */
  playerId: string | null;
  from: MoveOrigin;
  to: MoveDestination;
  /** Where the out was made (0–2 = first–third, 3 = home). Only set for an out on the bases. */
  outAt?: BaseIndex | 3;
}

export type PitchOutcome =
  | "ball"
  | "called_strike"
  | "swinging_strike"
  | "foul"
  | "in_play"
  | "intentional_walk";

export type BattedResult =
  | "single"
  | "double"
  | "triple"
  | "homerun"
  | "ground_out"
  | "fielders_choice"
  | "reached_on_error"
  | "double_play"
  | "fly_out"
  | "sacrifice_fly"
  | "pop_out"
  | "line_out"
  | "sacrifice_bunt"
  | "bunt_out";

interface PlayEventBase {
  /** Monotonic within one provider lifetime. */
  seq: number;
  /** Immutable authoritative snapshots on either side of the action. */
  before: State;
  after: State;
  inning: number;
  battingTeam: 0 | 1;
}

/** One thing somebody did while the ball was live, in the order in which it happened. */
export type RecordedStep = EventOf<
  "fielded" | "misplayed" | "missed" | "threw" | "touched" | "out" | "ballOver"
>;

/** What the new engine worked out about one pitch, for a picture that shows it as it was. */
export interface RecordedPitch {
  flight: PitchFlight;
  call: Call;
  /** Where the bat went and when, or that it was a bunt or a pitch taken. */
  swing: SwingAnswer;
  /** How the ball left the bat; null for a miss, and for a foul the engine says no more about. */
  launch: Launch | null;
  /** The way it went from there, in ticks of a fiftieth of a second; null without a launch. */
  path: BallPath | null;
  /** Where everybody was while the ball was in play; null when it never was. */
  track: Track | null;
  /** Everything that happened while the ball was live, in the track's ticks. */
  steps: RecordedStep[];
}

export interface PitchEvent extends PlayEventBase {
  kind: "pitch";
  batterId: string;
  pitcherId: string | null;
  pitchType: PitchType | null;
  /**
   * Where it crossed the plate; null when the simulator recorded none. An intentional walk has a
   * fixed spot far outside, which was never thrown: do not draw it.
   */
  location: PitchLocation | null;
  outcome: PitchOutcome;
  swung: boolean;
  /** How the ball came off the bat; null when it was not put in play. */
  contact: BattedBallType | "bunt" | null;
  result: BattedResult | "walk" | "strikeout" | null;
  /** Only in games on the new engine. */
  recorded?: RecordedPitch;
  moves: RunnerMove[];
  outs: number;
  runs: number;
  endsHalf: boolean;
  endsGame: boolean;
}

export interface StealEvent extends PlayEventBase {
  kind: "steal";
  batterId: string;
  pitcherId: string | null;
  success: boolean;
  /** The same as that of the pitch it came on. Only in games on the new engine. */
  recorded?: RecordedPitch;
  moves: RunnerMove[];
  outs: number;
  runs: 0;
  endsHalf: boolean;
  endsGame: boolean;
}

interface Replacement extends PlayEventBase {
  team: 0 | 1;
  inId: string;
  outId: string;
}

/** Someone off the bench takes over for a player who is on base. */
export interface PinchRunnerEvent extends Replacement {
  kind: "pinch_runner";
  base: BaseIndex;
}

export type SubstitutionEvent =
  | (Replacement & { kind: "pitching_change" | "pinch_hitter" })
  | PinchRunnerEvent;

export interface ShiftEvent extends PlayEventBase {
  kind: "defensive_shift";
  team: 0 | 1;
  on: boolean;
}

/** The game was replaced wholesale (new game, team setup, restored save). */
export interface SessionEvent extends PlayEventBase {
  kind: "session";
}

export type PlayEvent = PitchEvent | StealEvent | SubstitutionEvent | ShiftEvent | SessionEvent;

export const isSubstitution = (event: PlayEvent): event is SubstitutionEvent =>
  event.kind === "pitching_change" ||
  event.kind === "pinch_hitter" ||
  event.kind === "pinch_runner";

const SESSION_ACTIONS = new Set(["reset", "setTeams", "restore_game", "nextInning"]);
const PITCH_ACTIONS = new Set([
  "hit",
  "strike",
  "foul",
  "wait",
  "bunt_attempt",
  "intentional_walk",
]);

const HIT_RESULTS: Record<Exclude<Hit, Hit.Walk>, BattedResult> = {
  [Hit.Single]: "single",
  [Hit.Double]: "double",
  [Hit.Triple]: "triple",
  [Hit.Homerun]: "homerun",
};

const activePitcherId = (state: State): string | null => {
  const team = (1 - state.atBat) as 0 | 1;
  return state.rosterPitchers?.[team]?.[state.activePitcherIdx?.[team] ?? 0] ?? null;
};

const halfEnded = (before: State, after: State): boolean =>
  before.inning !== after.inning || before.atBat !== after.atBat;

type Runner = { playerId: string | null; from: MoveOrigin };

/** Occupied bases, lead runner first. */
const runnersOn = (state: State): Runner[] =>
  ([2, 1, 0] as const)
    .filter((base) => state.baseLayout[base])
    .map((base) => ({ playerId: state.baseRunnerIds?.[base] ?? null, from: base }));

/**
 * Runners never pass one another, so survivors map onto the final bases in order:
 * the first `runs` score and the rest fill the occupied bases from third down.
 */
const assignInOrder = (survivors: Runner[], runs: number, after: State): RunnerMove[] => {
  const bases = ([2, 1, 0] as const).filter((base) => after.baseLayout[base]);
  return survivors.map((runner, i): RunnerMove => {
    if (i < runs) return { ...runner, to: "home" };
    const to = bases[i - runs] ?? (runner.from === "batter" ? 0 : runner.from);
    return { ...runner, to };
  });
};

const holdAll = (runners: Runner[]): RunnerMove[] =>
  runners.map((r) => ({ ...r, to: r.from as BaseIndex }));

interface Resolved {
  result: PitchEvent["result"];
  moves: RunnerMove[];
  outs: number;
}

/** The simulator's own account of a ball in play, or null for a bunt or an older save. */
export const battedBallOf = ({
  before,
  after,
}: Pick<PlayEventBase, "before" | "after">): BattedBallRecord | null =>
  after.lastBattedBall && after.lastBattedBall !== before.lastBattedBall
    ? after.lastBattedBall
    : null;

const toEventMove = ({ id, from, to, outAt }: BattedBallRecord["moves"][number]): RunnerMove => ({
  playerId: id,
  from: from === 0 ? "batter" : ((from - 1) as BaseIndex),
  to: to === "out" ? "out" : to === 4 ? "home" : ((to - 1) as BaseIndex),
  ...(outAt && { outAt: (outAt - 1) as BaseIndex | 3 }),
});

const GROUNDERS: BattedBallType[] = ["weak_grounder", "hard_grounder"];

/** A low ball caught before it bounced was a low liner to anyone watching. */
const shownContact = ({ contact, caught }: BattedBallRecord): BattedBallType =>
  caught && GROUNDERS.includes(contact) ? "line_drive" : contact;

const caughtResult = (ball: BattedBallRecord, runs: number): BattedResult => {
  if (runs > 0) return "sacrifice_fly";
  if (ball.contact === "pop_up") return "pop_out";
  return shownContact(ball) === "line_drive" ? "line_out" : "fly_out";
};

const resolveFromRecord = (
  ball: BattedBallRecord,
  { hit, runs }: { hit: Hit | null; runs: number },
): Resolved => {
  const moves = ball.moves.map(toEventMove);
  const outs = moves.filter((move) => move.to === "out").length;
  if (ball.outcome === "home_run" || ball.outcome === "hit") {
    return { result: HIT_RESULTS[(hit ?? Hit.Single) as Exclude<Hit, Hit.Walk>], moves, outs };
  }
  return {
    result: ball.outcome === "fly_out" ? caughtResult(ball, runs) : ball.outcome,
    moves,
    outs,
  };
};

const batterReached = (before: State, after: State): boolean => {
  if (!after.baseLayout[0]) return false;
  if (!before.baseLayout[0]) return true;
  // First was already occupied: the batter is there unless the same known runner still is.
  const was = before.baseRunnerIds?.[0] ?? null;
  return was === null || (after.baseRunnerIds?.[0] ?? null) !== was;
};

const resolveOutInPlay = (
  before: State,
  after: State,
  contact: BattedBallType | "bunt",
  runs: number,
): Resolved => {
  const runners = runnersOn(before);
  const batter: Runner = {
    playerId: resolveBatterPlayerId(before, before.atBat, before.batterIndex[before.atBat]),
    from: "batter",
  };
  const ended = halfEnded(before, after);
  const batterOutAtFirst: RunnerMove = { ...batter, to: "out", outAt: 0 };
  const onGround = contact === "weak_grounder" || contact === "hard_grounder";

  if (onGround || contact === "bunt") {
    // Two outs on one ball: the runner from first is forced at second, then the batter.
    const outs = ended ? 3 - before.outs : after.outs - before.outs;
    if (outs === 2 && before.baseLayout[0]) {
      const others = runners.filter((r) => r.from !== 0);
      const forced = runners.find((r) => r.from === 0)!;
      return {
        result: "double_play",
        outs: 2,
        moves: [...holdAll(others), { ...forced, to: "out", outAt: 1 }, batterOutAtFirst],
      };
    }
    if (!ended && runners.length > 0 && batterReached(before, after)) {
      // Fielder's choice: the runner from first is forced; with first open, the one from second.
      const victim = runners.find((r) => r.from === (before.baseLayout[0] ? 0 : 1)) ?? runners[0];
      const survivors = [...runners.filter((r) => r !== victim), batter];
      return {
        result: "fielders_choice",
        outs: 1,
        moves: [
          ...assignInOrder(survivors, runs, after),
          { ...victim, to: "out", outAt: ((victim.from as number) + 1) as BaseIndex },
        ],
      };
    }
    if (contact === "bunt") {
      const advanced =
        runs > 0 || before.baseLayout.some((occupied, i) => occupied !== after.baseLayout[i]);
      if (!ended && advanced) {
        return {
          result: "sacrifice_bunt",
          outs: 1,
          moves: [...assignInOrder(runners, runs, after), batterOutAtFirst],
        };
      }
      return {
        result: "bunt_out",
        outs: 1,
        moves: [...holdAll(runners), { ...batter, to: "out" }],
      };
    }
    return { result: "ground_out", outs: 1, moves: [...holdAll(runners), batterOutAtFirst] };
  }

  const result: BattedResult =
    contact === "pop_up"
      ? "pop_out"
      : runs > 0
        ? "sacrifice_fly"
        : contact === "line_drive"
          ? "line_out"
          : "fly_out";
  const moves = ended ? holdAll(runners) : assignInOrder(runners, runs, after);
  return { result, outs: 1, moves: [...moves, { ...batter, to: "out" }] };
};

const derivePitch = (base: PlayEventBase, action: GameAction): PitchEvent => {
  const { before, after } = base;
  const team = before.atBat;
  const payload = (action.payload ?? {}) as {
    pitchType?: PitchType;
    swung?: boolean;
    battedBallType?: BattedBallType;
  };
  const batterId = resolveBatterPlayerId(before, team, before.batterIndex[team]);
  const runs = after.score[team] - before.score[team];
  const reached =
    after.playLog.length > before.playLog.length ? after.playLog[after.playLog.length - 1] : null;
  const endsHalf = halfEnded(before, after);

  const common = {
    ...base,
    kind: "pitch" as const,
    batterId,
    pitcherId: activePitcherId(before),
    pitchType: payload.pitchType ?? null,
    location: after.atBatPitches?.at(-1)?.location ?? null,
    runs,
    endsHalf,
    endsGame: after.gameOver,
  };
  const runners = runnersOn(before);
  const batter: Runner = { playerId: batterId, from: "batter" };

  const isBunt = action.type === "bunt_attempt";
  if (action.type === "hit" || isBunt) {
    const contact = isBunt ? "bunt" : (payload.battedBallType ?? "line_drive");
    const ball = isBunt ? null : battedBallOf(base);
    const resolved: Resolved = ball
      ? resolveFromRecord(ball, { hit: reached?.event ?? null, runs })
      : reached && reached.event !== Hit.Walk
        ? {
            result: HIT_RESULTS[reached.event as Exclude<Hit, Hit.Walk>],
            outs: 0,
            moves: assignInOrder([...runners, batter], runs, after),
          }
        : resolveOutInPlay(before, after, contact, runs);
    return {
      ...common,
      ...resolved,
      outcome: "in_play",
      swung: !isBunt,
      contact: ball ? shownContact(ball) : contact,
    };
  }

  if (reached) {
    return {
      ...common,
      outcome: action.type === "intentional_walk" ? "intentional_walk" : "ball",
      swung: false,
      contact: null,
      result: "walk",
      outs: 0,
      moves: assignInOrder([...runners, batter], runs, after),
    };
  }

  const struckOut =
    action.type !== "foul" && after.strikeoutLog.length > before.strikeoutLog.length;
  const outcome: PitchOutcome =
    action.type === "foul"
      ? "foul"
      : action.type === "strike"
        ? payload.swung
          ? "swinging_strike"
          : "called_strike"
        : struckOut || after.strikes > before.strikes
          ? "called_strike"
          : "ball";
  return {
    ...common,
    outcome,
    swung: outcome === "foul" || outcome === "swinging_strike",
    contact: null,
    result: struckOut ? "strikeout" : null,
    outs: struckOut ? 1 : 0,
    moves: [...holdAll(runners), ...(struckOut ? [{ ...batter, to: "out" as const }] : [])],
  };
};

const deriveSteal = (base: PlayEventBase, action: GameAction): StealEvent => {
  const { before, after } = base;
  const from = (action.payload as { base: 0 | 1 }).base;
  const endsHalf = halfEnded(before, after);
  const success = !endsHalf && after.outs === before.outs;
  const target = (from + 1) as BaseIndex;
  const moves = runnersOn(before).map((r): RunnerMove => {
    if (r.from !== from) return { ...r, to: r.from as BaseIndex };
    return success ? { ...r, to: target } : { ...r, to: "out", outAt: target };
  });
  return {
    ...base,
    kind: "steal",
    batterId: resolveBatterPlayerId(before, before.atBat, before.batterIndex[before.atBat]),
    pitcherId: activePitcherId(before),
    success,
    moves,
    outs: success ? 0 : 1,
    runs: 0,
    endsHalf,
    endsGame: after.gameOver,
  };
};

const NOT_ON_BASE = -1;

const deriveSubstitution = (base: PlayEventBase, action: GameAction): SubstitutionEvent | null => {
  const { before, after } = base;
  const {
    teamIdx: team,
    kind,
    lineupIdx,
  } = action.payload as {
    teamIdx: 0 | 1;
    kind: "batter" | "pitcher";
    lineupIdx?: number;
  };
  if (kind === "pitcher") {
    return {
      ...base,
      kind: "pitching_change",
      team,
      outId: before.rosterPitchers[team][before.activePitcherIdx[team]],
      inId: after.rosterPitchers[team][after.activePitcherIdx[team]],
    };
  }
  if (lineupIdx === undefined) return null;
  const change = {
    ...base,
    team,
    outId: before.lineupOrder[team][lineupIdx],
    inId: after.lineupOrder[team][lineupIdx],
  };
  const from =
    team === before.atBat ? (before.baseRunnerIds ?? []).indexOf(change.outId) : NOT_ON_BASE;
  return from !== NOT_ON_BASE && before.baseLayout[from]
    ? { ...change, kind: "pinch_runner", base: from as BaseIndex }
    : { ...change, kind: "pinch_hitter" };
};

/**
 * Describes one reducer transition, or returns null when nothing visible happened
 * (a no-op action, a decision prompt, a one-pitch modifier).
 */
export const derivePlayEvent = (
  before: State,
  action: GameAction,
  after: State,
  seq: number,
): PlayEvent | null => {
  if (before === after) return null;
  const base: PlayEventBase = {
    seq,
    before,
    after,
    inning: before.inning,
    battingTeam: before.atBat,
  };
  if (SESSION_ACTIONS.has(action.type)) return { ...base, kind: "session" };
  if (PITCH_ACTIONS.has(action.type)) return derivePitch(base, action);
  if (action.type === "steal_attempt") return deriveSteal(base, action);
  if (action.type === "make_substitution") return deriveSubstitution(base, action);
  if (action.type === "set_defensive_shift" && before.defensiveShift !== after.defensiveShift) {
    const team = (1 - before.atBat) as 0 | 1;
    return { ...base, kind: "defensive_shift", team, on: after.defensiveShift };
  }
  return null;
};

/** How many recent events stay available to presentation consumers. */
export const PLAY_EVENT_BUFFER = 64;

export interface SimulationState {
  game: State;
  events: PlayEvent[];
  nextSeq: number;
}

/** Events only describe the game, so failing to describe a move must never stop it. */
const describe: typeof derivePlayEvent = (before, action, after, seq) => {
  try {
    return derivePlayEvent(before, action, after, seq);
  } catch (error) {
    appLog.error(`[play events] could not describe "${action.type}":`, error);
    return {
      seq,
      before,
      after,
      inning: before.inning,
      battingTeam: before.atBat,
      kind: "session",
    };
  }
};

/** Lifts a pure game reducer so each transition also records its typed play event. */
export const withPlayEvents =
  (gameReducer: (state: State, action: GameAction) => State) =>
  (sim: SimulationState, action: GameAction): SimulationState => {
    const game = gameReducer(sim.game, action);
    if (game === sim.game) return sim;
    const event = describe(sim.game, action, game, sim.nextSeq);
    if (!event) return { ...sim, game };
    return {
      game,
      events: [...sim.events, event].slice(-PLAY_EVENT_BUFFER),
      nextSeq: sim.nextSeq + 1,
    };
  };
