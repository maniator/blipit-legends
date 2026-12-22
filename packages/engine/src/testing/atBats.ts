import type {
  Call,
  CheckedSwing,
  Foul,
  Game,
  GameEvent,
  Launch,
  PitchFlight,
  Setup,
  Situation,
} from "../contract";
import { foulKind } from "../physics";
import { advance, createGame } from "../steps";

/** One pitch as it was thrown and what came of it. */
export interface PitchSeen {
  flight: PitchFlight;
  call: Call;
  correct: boolean;
  balls: number;
  strikes: number;
  launch: Launch | null;
  check: CheckedSwing | null;
  foul: Foul | null;
  /** Number of the at-bat, to tell where one ends. */
  atBat: number;
}

/**
 * Pitch after pitch from a real game that never moves on: every at-bat begins with the bases
 * empty and nobody out, and ends with the call. Far quicker than whole games, for counting.
 */
export const throwAtBats = (
  setup: Setup,
  atBats: number,
  start: Partial<Situation> = {},
): PitchSeen[] => {
  const seen: PitchSeen[] = [];
  let ready = advance(createGame(setup), { until: "phase" }).game;
  const { teams } = ready.now;
  for (let atBat = 0; atBat < atBats; atBat++) {
    const { batting } = ready.now;
    const up = atBat % 9;
    const now: Situation = {
      ...ready.now,
      ...{ balls: 0, strikes: 0, outs: 0, thrown: [], asked: ["met"], order: null },
      ...{ bases: [null, null, null], score: [0, 0], going: null, inning: 1 },
      teams: [
        { ...teams[0], up },
        { ...teams[1], up },
      ],
      ...start,
    };
    let game: Game = { ...ready, now, phase: { at: "between" }, waiting: [] };
    let flight: PitchFlight | null = null;
    for (let over = false; !over; ) {
      const next = advance(game, { until: "phase" });
      game = next.game;
      for (const e of next.events) {
        if (e.type === "pitch") flight = e.flight;
        if (e.type === "call" && flight) {
          const { call, correct, count, check, foul } = e;
          const launch = next.events.find(isContact)?.launch ?? null;
          seen.push({ flight, call, correct, ...count, launch, check, foul, atBat });
        }
      }
      const launch = next.events.find(isContact)?.launch;
      if (launch && flight && isFoul(launch)) {
        // Whether somebody catches it is the fielders' part: here it is just a foul.
        const { balls, strikes, thrown } = game.now;
        const { kind, spot } = flight;
        const foul = { kind: foulKind(launch), launch };
        const what = { flight, call: "foul", correct: true, check: null, foul } as const;
        seen.push({ ...what, balls, strikes, launch: null, atBat });
        const after = [...thrown, { kind, spot, call: "foul" as const }];
        const now = { ...game.now, strikes: Math.min(2, strikes + 1), thrown: after };
        game = { ...game, now, phase: { at: "between" }, waiting: [] };
        continue;
      }
      over = game.phase.at === "live" || game.now.batting !== batting || game.now.outs > 0;
      if (game.phase.at === "between" && game.now.balls + game.now.strikes === 0) over = true;
    }
    ready = { ...ready, now: { ...ready.now, pitchNo: game.now.pitchNo } };
  }
  return seen;
};
const isContact = (e: GameEvent) => e.type === "contact";
const isFoul = ({ spray }: Launch) => Math.abs(spray) > 45;

const share = (part: number, whole: number): number => (whole === 0 ? 0 : part / whole);

/** The usual numbers, each a share from 0 to 1. */
export const ratesOf = (pitches: readonly PitchSeen[]) => {
  const count = (want: (p: PitchSeen) => boolean) => pitches.filter(want).length;
  const inside = ({ flight: { spot } }: PitchSeen) =>
    Math.abs(spot.x) <= 1 && Math.abs(spot.y) <= 1;
  const took = ({ call }: PitchSeen) =>
    call === "ball" || call === "calledStrike" || call === "hitBatter";
  // Baseball Savant counts a foul tip among the misses.
  const missed = ({ call }: PitchSeen) => call === "swingingStrike" || call === "foulTip";
  const looking = (p: PitchSeen) => p.call === "calledStrike" && p.strikes === 2;
  const atBats = new Set(pitches.map((p) => p.atBat)).size;
  const zone = count(inside);
  const swings = count((p) => !took(p));
  const zoneSwings = count((p) => inside(p) && !took(p));
  const chases = swings - zoneSwings;
  const strikeouts = count((p) => looking(p) || (missed(p) && p.strikes === 2));
  const taken = count((p) => p.call === "ball" || p.call === "calledStrike");
  return {
    zone: share(zone, pitches.length),
    swing: share(swings, pitches.length),
    zoneSwing: share(zoneSwings, zone),
    chase: share(chases, pitches.length - zone),
    zoneContact:
      1 -
      share(
        count((p) => inside(p) && missed(p)),
        zoneSwings,
      ),
    chaseContact:
      1 -
      share(
        count((p) => !inside(p) && missed(p)),
        chases,
      ),
    whiff: share(count(missed), swings),
    calledStrikes: share(
      count((p) => p.call === "calledStrike"),
      taken,
    ),
    wrongCalls: share(
      count((p) => !p.correct),
      taken,
    ),
    strikeouts: share(strikeouts, atBats),
    looking: share(count(looking), strikeouts),
    walks: share(
      count((p) => p.call === "ball" && p.balls === 3),
      atBats,
    ),
    checks: share(
      count((p) => p.check !== null),
      pitches.length,
    ),
    went: share(
      count((p) => p.check?.went === true),
      count((p) => p.check !== null),
    ),
    foulTips: share(
      count((p) => p.call === "foulTip"),
      pitches.length,
    ),
    fouls: share(
      count((p) => p.call === "foul"),
      pitches.length,
    ),
    hitBatters: share(
      count((p) => p.call === "hitBatter"),
      atBats,
    ),
    pitches: pitches.length / atBats,
  };
};
