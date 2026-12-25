import { pickReliever, styledReliever } from "../brains";
import type { Advance, Answer, Game, Order, PlayerId, Setup, StopAt } from "../contract";
import { playerOf, sheetProblem, startingTeam } from "../people";
import { isUmpire } from "../physics";
import { afterPlay } from "../referee";
import { askManagers, newBatter, takeAnswer } from "./decide";
import { applyWaiting, changePitcher, isPitcher, refuseWaiting, takeOrders } from "./orders";
import { atThePlate, choosePitch, chooseSwing, deliver, tickLive } from "./pitch";
import { AFTER_WALK, FRESH_HALF, NO_STEAL, unmark } from "./seats";
import { batterId, batterNow, emit, fielding, go, pitcherNow, startWork, type Work } from "./work";

/** Changes with every release that can make the same seed play differently. */
export const ENGINE_VERSION = "4";

export const createGame = (setup: Setup): Game => {
  for (const sheet of setup.teams) {
    const problem = sheetProblem(sheet);
    if (problem) throw new Error(`${sheet.name}: ${problem}`);
  }
  if (setup.umpires && !isUmpire(setup.umpires.plate))
    throw new Error("The plate umpire needs a miss rate and a zone");
  const [away, home] = setup.teams;
  if (Object.keys(away.players).some((id) => id in home.players))
    throw new Error("The same player is on both teams");
  return {
    engine: ENGINE_VERSION,
    continuedBy: [],
    setup,
    now: {
      inning: 0,
      batting: 1,
      outs: 0,
      balls: 0,
      strikes: 0,
      score: [0, 0],
      bases: [null, null, null],
      teams: [startingTeam(setup.teams[0]), startingTeam(setup.teams[1])],
      pitchNo: 0,
      thrown: [],
      order: null,
      style: null,
      going: null,
      asked: [],
      missedOuts: 0,
      spared: false,
    },
    phase: { at: "between" },
    held: [],
    open: null,
    chosen: null,
    waiting: [],
    nextEvent: 0,
  };
};

const startHalf = (work: Work): void => {
  const { game } = work;
  const { now, setup } = game;
  now.batting = now.batting === 0 ? 1 : 0;
  if (now.batting === 0) now.inning++;
  Object.assign(now, {
    outs: 0,
    balls: 0,
    strikes: 0,
    missedOuts: 0,
    spared: false,
    thrown: [],
    asked: [FRESH_HALF],
    style: null,
    order: null,
    going: null,
  });
  now.bases = [null, null, null];
  let runner: PlayerId | null = null;
  if (setup.rules.extraInningRunner && now.inning > setup.rules.innings) {
    const { batting, up } = now.teams[now.batting];
    runner = batting[(up + batting.length - 1) % batting.length]!;
    now.bases[1] = { id: runner, pitcher: pitcherNow(game).id, earned: false };
  }
  emit(work, {
    type: "halfStart",
    inning: now.inning,
    batting: now.batting,
    runnerOnSecond: runner,
  });
};

/** Someone who batted for the pitcher doesn't take the mound while there is a reliever left. */
const fillMound = (work: Work): void => {
  const { game } = work;
  const def = fielding(game);
  const { fielders, bullpen } = game.now.teams[def];
  if (isPitcher(game, def, fielders.P) || bullpen.length === 0) return;
  const arms = bullpen.map((id) => playerOf(game.setup, def, id));
  const pick = game.setup.teams[def].manager ? styledReliever : pickReliever;
  const on = pick(game.now, def, arms, batterNow(game), game.setup.rules.innings);
  changePitcher(work, def, on, "computer");
};

/** Writes the ruling on the scoreboard and works out what comes next. */
const finishPlay = (work: Work): void => {
  const { game } = work;
  const { now, phase, setup } = game;
  if (phase.at !== "dead") return;
  const { ruling, play } = phase;
  const batter = batterId(game);
  const pitcher = pitcherNow(game).id;
  // Outs of a live play were announced as they happened; a strikeout waits until it stands.
  if (!play) for (const out of ruling.outs) emit(work, { type: "out", out });
  now.outs += ruling.outs.length;
  const mound = now.teams[fielding(game)];
  mound.allowed += ruling.runs.filter((run) => run.pitcher === pitcher).length;
  now.score[now.batting] += ruling.runs.length;
  // Whoever moved up is a new question.
  if (now.bases.some((runner, bag) => runner?.id !== ruling.bases[bag]?.id)) unmark(game, NO_STEAL);
  now.bases = ruling.bases;
  now.balls = ruling.count.balls;
  now.strikes = ruling.count.strikes;
  const struckOutButSafe =
    ruling.batter === "strikeout" && !ruling.outs.some((out) => out.id === batter);
  // One out was given away, however many times this batter was let off.
  const reached = ruling.batter !== null && !ruling.outs.some((out) => out.id === batter);
  if (
    ruling.batter === "error" ||
    (struckOutButSafe && play?.away === "passedBall") ||
    (reached && now.spared)
  )
    now.missedOuts++;
  const dropped = phase.pitch?.call === "foul" && (play?.errors.length ?? 0) > 0;
  now.spared = ruling.batter === null && (now.spared || dropped);
  // A bunt stays on until it is down or there are two strikes, and a steal until the runner has
  // had the chance to finish it: a foul sends them back.
  const again = ruling.batter === null;
  if (phase.pitch) {
    const { flight, call } = phase.pitch;
    now.thrown.push({ kind: flight.kind, spot: flight.spot, call });
  }
  if (!(again && now.order === "bunt" && now.strikes < 2)) now.order = null;
  if (!(again && phase.pitch?.call === "foul")) now.going = null;
  now.asked = now.asked.filter((mark) => mark !== AFTER_WALK);
  emit(work, {
    type: "playOver",
    batting: now.batting,
    batter,
    pitcher,
    ruling,
    steal: play?.steal ?? null,
    away: play?.away ?? null,
    errors: play?.errors ?? [],
    launch: play?.launch ?? null,
    landing: play?.landing ?? null,
    ...(play?.robbed && { robbed: play.robbed }),
    fieldedBy: play?.fieldedBy ?? null,
    track: play?.track ?? null,
    after: {
      score: now.score,
      outs: now.outs,
      balls: now.balls,
      strikes: now.strikes,
      bases: now.bases,
    },
  });
  if (ruling.batter !== null) {
    const team = now.teams[now.batting];
    team.up = (team.up + 1) % team.batting.length;
    team.turns[batter] = (team.turns[batter] ?? 0) + 1;
    mound.battersFaced++;
    now.style = null;
    now.thrown = [];
    now.asked = now.asked.filter((mark) => mark.startsWith("half"));
    if (ruling.batter === "intentionalWalk") now.asked.push(AFTER_WALK);
  }
  const next = afterPlay(now, setup.rules);
  if (next === "goOn") return go(work, { at: "between" });
  mound.shift = false;
  if (next !== "halfOver") refuseWaiting(work);
  emit(work, { type: "halfEnd", inning: now.inning, batting: now.batting });
  if (next === "halfOver") {
    startHalf(work);
    return go(work, { at: "between" });
  }
  const walkOff = now.batting === 1 && now.score[1] > now.score[0];
  emit(work, { type: "gameEnd", score: now.score, walkOff });
  go(work, { at: "final" });
};

const between = (work: Work): void => {
  const { game } = work;
  if (game.nextEvent === 0 || game.now.inning === 0) {
    emit(work, { type: "gameStart" });
    startHalf(work);
  }
  applyWaiting(work);
  fillMound(work);
  newBatter(work);
  if (askManagers(work)) return;
  unmark(game, FRESH_HALF);
  game.now.pitchNo++;
  go(work, { at: "set" });
};

const step = (work: Work): void => {
  const { phase } = work.game;
  switch (phase.at) {
    case "between":
      return between(work);
    case "set":
      return choosePitch(work);
    case "delivery":
      return deliver(work, phase);
    case "flight":
      return chooseSwing(work, phase);
    case "plate":
      return atThePlate(work, phase);
    case "live":
      return tickLive(work, phase);
    case "dead":
      return finishPlay(work);
    case "final":
  }
};

/** Counts half innings from 1. A game that hasn't begun counts as its first. */
const halfOf = ({ now }: Game): number => Math.max(1, now.inning * 2 - 1 + now.batting);

const reached = (until: StopAt, before: Game, now: Game): boolean => {
  switch (until) {
    case "now":
    case "tick":
      return true;
    case "phase":
      return now.phase.at !== before.phase.at;
    case "pitch":
      return now.phase.at === "between";
    case "half":
      return halfOf(now) > halfOf(before);
    case "final":
      return false;
  }
};

/**
 * Moves a game on. It stops at `until`, or sooner when someone has to answer a question. With
 * `now` it only takes the answer and the orders; those that need a dead ball still wait for one.
 * The game passed in is never changed.
 */
export const advance = (
  game: Game,
  { answer, orders = [], until }: { answer?: Answer; orders?: readonly Order[]; until: StopAt },
): Advance => {
  const work = startWork(game);
  if (orders.length > 0) takeOrders(work, orders);
  if (answer) takeAnswer(work, answer);
  while (until !== "now" && !work.game.open && work.game.phase.at !== "final") {
    step(work);
    if (reached(until, game, work.game)) break;
  }
  return work;
};
