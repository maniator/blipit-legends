import type { FieldView } from "../brains";
import { fielderBrain, readPlay, runnerBrain } from "../brains";
import type {
  Bag,
  FielderNow,
  FieldSpot,
  Game,
  Launch,
  LivePlay,
  OutMade,
  PlayerId,
  RunnerNow,
  Strategy,
} from "../contract";
import { clamp } from "../math";
import {
  armSpeed,
  batSide,
  FIELD_SPOTS,
  fieldSpeed,
  firstStep,
  hardMisses,
  isOutfield,
  mistakes,
  playerOf,
  runSpeed,
} from "../people";
import type { Alignment } from "../physics";
import {
  BAG_AT,
  ballAt,
  battedPath,
  distance,
  HOME,
  jumpOff,
  landingOf,
  LEG,
  loosePath,
  onPath,
  readySpot,
  TICKS,
  WINDUP,
} from "../physics";
import type { Dice } from "../random";
import type { Hands, PlayFact } from "../referee";
import { endPlay, forcedTo, isInfieldFly, isPlayOver, running, tickPlay } from "../referee";
import { isHeld, playerSeat } from "./seats";
import { batterId, batterNow, batting, fielding, pitcherNow } from "./work";

/** Ticks between two looks at the field. */
const THINK = 5;
const TRACK = 5;
/** Seconds after the pitcher's first move at which a runner takes off. */
const JUMP = 0;
/** How much the jump differs from one try to the next, in seconds. */
const JUMP_LUCK = 0.24;
/** Metres off each base at which a stealing runner starts, and where the others are at contact. */
export const LEAD: Record<1 | 2 | 3, number> = { 1: 5.5, 2: 7.7, 3: 3 };
const SECOND_LEAD: Record<1 | 2 | 3, number> = { 1: 5.2, 2: 6.4, 3: 4.2 };

/**
 * What a team's strategy does on the bases: metres more or less of a lead to steal from, and
 * seconds less or more that its runners want to spare before they try for an extra base.
 */
export const RUNNING: Record<Strategy, { lead: number; dares: number }> = {
  aggressive: { lead: 0.35, dares: 0.12 },
  contact: { lead: 0.06, dares: 0.03 },
  balanced: { lead: 0, dares: 0 },
  power: { lead: -0.12, dares: -0.03 },
  patient: { lead: -0.25, dares: -0.08 },
};
/** The strategy is the manager's. A pinch hitter's own style is only for their bat. */
export const runningOf = (game: Game) => RUNNING[game.now.teams[batting(game)].strategy];

const alignment = (game: Game, from: Pick<PlayStart, "start" | "bunt">): Alignment => {
  const { now, setup } = game;
  const batter = playerOf(setup, batting(game), batterId(game));
  const [mine, theirs] = [now.score[batting(game)], now.score[fielding(game)]];
  const [first, second, third] = now.bases;
  // A race to a bag has to look the same in the forecast, whatever the score.
  const race = from.start !== "contact";
  return {
    bats: batSide(batter, pitcherNow(game)),
    power: batter.ratings.power,
    shift: now.teams[fielding(game)].shift,
    outs: race ? 1 : now.outs,
    onFirst: first !== null,
    onSecond: second !== null,
    onThird: third !== null,
    runMatters:
      !race && now.inning >= setup.rules.innings - 2 && (mine === theirs || mine === theirs - 1),
    bunt: from.bunt,
  };
};

/** Where everyone in the field waits for the next pitch. They come in for a bunt only once they see it. */
export const readySpots = (game: Game): Record<FieldSpot, readonly [number, number]> => {
  const by = alignment(game, { start: "contact", bunt: false });
  return Object.fromEntries(FIELD_SPOTS.map((spot) => [spot, readySpot(spot, by)])) as Record<
    FieldSpot,
    readonly [number, number]
  >;
};

const spotAt = (spot: FieldSpot, by: Alignment, going: Bag | null): readonly [number, number] => {
  const [x, z] = readySpot(spot, by);
  if (going === 2 && spot === (by.bats === "R" ? "2B" : "SS")) {
    // On his way since the pitcher moved.
    const [bx, bz] = BAG_AT[2];
    return [bx + (x - bx) * 0.25, bz + (z - bz) * 0.25];
  }
  if (going === 3 && spot === "3B") return BAG_AT[3];
  return [x, z];
};

export interface PlayStart {
  start: LivePlay["start"];
  launch: Launch | null;
  /** Seconds from release to the plate, for runners who left with the pitch. */
  flight: number;
  going: PlayerId | null;
  batterRuns: boolean;
  bunt: boolean;
  away: LivePlay["away"];
  outs: OutMade[];
}

export const startPlay = (game: Game, dice: Dice, from: PlayStart): LivePlay => {
  const { setup, now } = game;
  const [off, def] = [batting(game), fielding(game)];
  const style = runningOf(game);
  const runner = (id: PlayerId, base: 0 | 1 | 2 | 3): RunnerNow => {
    const speed = runSpeed(playerOf(setup, off, id)) * (1 + dice.normal("legs", id) * 0.02);
    const goes = id === from.going;
    let along = base === 0 ? 0 : base * LEG + (goes ? LEAD[base] + style.lead : SECOND_LEAD[base]);
    let pace = 0;
    if (goes) {
      // Left on the pitcher's first move, after a jump.
      const jump = JUMP + clamp(dice.normal("jump", id), -2.5, 2.5) * JUMP_LUCK;
      const start = jumpOff(WINDUP + from.flight - jump, speed);
      along += start.ran;
      pace = start.pace;
    }
    const left = base === 0 && batSide(batterNow(game), pitcherNow(game)) === "L" ? 0.1 : 0;
    const waits =
      base === 0
        ? 0.36 - left + clamp(dice.normal("box", id), -2, 2) * 0.05
        : from.start === "loose"
          ? 0.35
          : 0.15;
    const starts = goes ? 0 : Math.max(1, Math.round(waits * TICKS));
    return {
      ...{ id, from: base, touched: base, along, pace, speed, starts },
      ...{ mustReturn: false, done: null },
    };
  };
  const runners: RunnerNow[] = [];
  for (const base of [3, 2, 1] as const) {
    const on = now.bases[base - 1];
    if (on) runners.push(runner(on.id, base));
  }
  const batter = batterId(game);
  if (from.batterRuns) runners.push(runner(batter, 0));
  const goingTo = from.going ? ((runners.find((r) => r.id === from.going)!.from + 1) as Bag) : null;
  const by = alignment(game, from);
  const fielders = FIELD_SPOTS.map((spot): FielderNow => {
    const id = now.teams[def].fielders[spot];
    const player = playerOf(setup, def, id);
    const [x, z] = spotAt(spot, by, from.start === "steal" ? goingTo : null);
    return {
      id,
      spot,
      x,
      z,
      vx: 0,
      vz: 0,
      ran: 0,
      lunge: null,
      speed: fieldSpeed(player),
      arm: armSpeed(player, spot),
      busyUntil:
        from.start === "steal"
          ? 0
          : Math.max(
              2,
              Math.round((firstStep(player, spot) + dice.normal("react", spot) * 0.03) * TICKS),
            ),
    };
  });
  const catcher = now.teams[def].fielders.C;
  const batted = from.launch ? battedPath(from.launch, 0, setup.weather) : null;
  const play: LivePlay = {
    tick: 0,
    start: from.start,
    away: from.away,
    going: from.going,
    launch: from.launch,
    landing: batted && landingOf(batted),
    foul: batted?.leaves?.how === "foul",
    bunt: from.bunt,
    ...(style.dares !== 0 && { dares: style.dares }),
    ball: batted
      ? { mode: "batted", path: batted }
      : from.start === "steal"
        ? { mode: "held", by: catcher, since: 0 }
        : {
            mode: "loose",
            path: loosePath(dice.normal("away") * 0.6, 4 + 7 * dice.chance("far"), 0),
          },
    fielders,
    runners,
    outsBefore: now.outs,
    outs: from.outs,
    scored: [],
    reached: [],
    firstUp: null,
    handled: from.start === "steal" ? [catcher] : [],
    errors: [],
    caught: false,
    infieldFly: false,
    over: null,
    throws: 0,
    quiet: 0,
    control: {},
    intents: {},
    track: setup.tracks
      ? { every: TRACK, from: 0, who: [...fielders, ...runners].map((p) => p.id), rows: [] }
      : null,
  };
  if (
    play.ball.mode === "batted" &&
    !play.foul &&
    isInfieldFly(now, from.launch!, distance(HOME, play.landing!), from.bunt)
  ) {
    play.infieldFly = true;
    play.runners[play.runners.length - 1]!.done = "out";
    play.outs.push({ id: batter, how: "infieldFly", credit: [nearest(play)], at: null, tick: 0 });
  }
  return play;
};

/** The infielder under an infield fly gets the out. */
const nearest = (play: LivePlay): PlayerId => {
  const { ball } = play;
  const landing =
    ball.mode === "held" ? { x: 0, z: 0 } : ballAt(ball.path, Math.floor(ball.path.lands));
  const far = (f: FielderNow) => distance([f.x, f.z], [landing.x, landing.z]);
  return play.fielders
    .filter((f) => !isOutfield(f.spot))
    .reduce((best, f) => (far(f) < far(best) ? f : best)).id;
};

const viewOf = (play: LivePlay): FieldView => {
  const runners = running(play);
  const forced: Record<PlayerId, Bag> = {};
  for (const r of runners) {
    const bag = forcedTo(play, r);
    if (bag) forced[r.id] = bag;
  }
  const { ball } = play;
  return {
    tick: play.tick,
    outs: play.outsBefore + play.outs.length,
    caught: play.caught,
    throws: play.throws,
    going: play.going,
    bunt: play.bunt,
    dares: play.dares ?? 0,
    // Whether a throw is off line is not something anyone can see yet.
    ball: ball.mode === "thrown" ? { mode: "thrown", path: ball.path, to: ball.to } : ball,
    fielders: play.fielders,
    runners,
    forced,
    intents: play.intents,
  };
};

const think = (play: LivePlay, held: (id: PlayerId) => boolean, facts: PlayFact[]): void => {
  const view = viewOf(play);
  const read = readPlay(view);
  const intents: LivePlay["intents"] = {};
  for (const f of play.fielders)
    intents[f.id] = play.control[f.id]?.intent ?? fielderBrain(view, read, f.id);
  for (const r of view.runners)
    intents[r.id] = play.control[r.id]?.intent ?? runnerBrain(view, read, r.id, held(r.id));
  for (const [by, intent] of Object.entries(intents)) {
    // Told once, when the player makes up their mind.
    if (play.control[by] || !("why" in intent) || !intent.why) continue;
    const before = play.intents[by];
    if (before && "why" in before && before.do === intent.do) continue;
    facts.push({ type: "chose", by, what: intent.do, why: intent.why, tick: play.tick });
  }
  play.intents = intents;
};

const ballSpot = (play: LivePlay): [number, number, number] => {
  const { ball } = play;
  if (ball.mode === "held") {
    const f = play.fielders.find((one) => one.id === ball.by)!;
    return [f.x, 1.2, f.z];
  }
  const at = ballAt(ball.path, play.tick);
  return [at.x, at.height, at.z];
};

const sample = (play: LivePlay): void => {
  if (!play.track || play.tick % play.track.every !== 0) return;
  const cm = (metres: number) => Math.round(metres * 100);
  if (play.track.rows.length === 0) play.track.from = play.tick;
  play.track.rows.push([
    ...play.fielders.flatMap((f) => [cm(f.x), cm(f.z)]),
    ...play.runners.flatMap((r) => {
      const [x, z] = onPath(Math.min(r.along, 4 * LEG));
      return [cm(x), cm(z)];
    }),
    ...ballSpot(play).map(cm),
  ]);
};

const nobody = () => false;

/** One tick: look, decide, move, rule. True when the play is over. */
export const stepPlay = (
  play: LivePlay,
  hands: Hands,
  dice: Dice,
  facts: PlayFact[],
  held: (id: PlayerId) => boolean = nobody,
): boolean => {
  if (play.tick === 0) sample(play);
  if (play.tick % THINK === 0) think(play, held, facts);
  const news = tickPlay(play, hands, dice, facts);
  const over = isPlayOver(play, facts);
  if (over) endPlay(play, facts);
  else if (news) think(play, held, facts);
  sample(play);
  return over;
};

/** Chance of a mistake with the glove or the arm, by fielder. */
export const handsOf = (game: Game): Hands => {
  const def = fielding(game);
  const hands: Hands = { drop: {}, wild: {}, hard: {} };
  for (const spot of FIELD_SPOTS) {
    const player = playerOf(game.setup, def, game.now.teams[def].fielders[spot]);
    const { drop, wild } = mistakes(player, spot);
    hands.drop[player.id] = drop;
    hands.wild[player.id] = wild;
    hands.hard[player.id] = hardMisses(player);
  }
  return hands;
};

/** Is a person holding this runner's seat? */
export const isRunnerHeld =
  (game: Game) =>
  (id: PlayerId): boolean =>
    isHeld(game, playerSeat(batting(game), id));
