import type {
  Advance,
  Answer,
  AskMap,
  Game,
  Order,
  PitchPlan,
  PlayerId,
  Setup,
  Side,
  StopAt,
  SwingAnswer,
} from "../contract";
import { sheetProblem, startingTeam } from "../people";
import { afterPlay } from "../referee";
import { AFTER_WALK, askManagers, newBatter, takeAnswer } from "./decide";
import { applyWaiting, changePitcher, takeOrders } from "./orders";
import { atThePlate, choosePitch, chooseSwing, deliver, tickLive } from "./pitch";
import { batterId, emit, fielding, go, pitcherNow, startWork, type Work } from "./work";

/** Changes with every release that can make the same seed play differently. */
export const ENGINE_VERSION = "1";

export const createGame = (setup: Setup): Game => {
  for (const sheet of setup.teams) {
    const problem = sheetProblem(sheet);
    if (problem) throw new Error(`${sheet.name}: ${problem}`);
  }
  return {
    engine: ENGINE_VERSION,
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
      order: null,
      style: null,
      going: null,
      asked: [],
      missedOuts: 0,
    },
    phase: { at: "between" },
    held: [],
    open: null,
    waiting: [],
    nextEvent: 0,
  };
};

const isPitcher = (game: Game, side: Side, id: PlayerId): boolean => {
  const sheet = game.setup.teams[side];
  return id === sheet.startingPitcher || sheet.bullpen.includes(id);
};

const startHalf = (work: Work): void => {
  const { game } = work;
  const { now, setup } = game;
  now.batting = now.batting === 0 ? 1 : 0;
  if (now.batting === 0) now.inning++;
  Object.assign(now, { outs: 0, balls: 0, strikes: 0, missedOuts: 0, asked: [], style: null });
  now.bases = [null, null, null];
  const def = fielding(game);
  const team = now.teams[def];
  team.shift = false;
  // Someone who batted for the pitcher doesn't take the mound while there is a reliever left.
  if (!isPitcher(game, def, team.fielders.P) && team.bullpen.length > 0) {
    const on = team.bullpen[0]!;
    changePitcher(work, def, on);
  }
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

/** Writes the ruling on the scoreboard and works out what comes next. */
const finishPlay = (work: Work): void => {
  const { game } = work;
  const { now, phase, setup } = game;
  if (phase.at !== "dead") return;
  const { ruling, play } = phase;
  const batter = batterId(game);
  const pitcher = pitcherNow(game).id;
  now.outs += ruling.outs.length;
  now.score[now.batting] += ruling.runs.length;
  now.bases = ruling.bases;
  now.balls = ruling.count.balls;
  now.strikes = ruling.count.strikes;
  if (ruling.batter === "error") now.missedOuts++;
  now.order = null;
  now.going = null;
  now.asked = now.asked.filter((mark) => mark !== AFTER_WALK);
  emit(work, {
    type: "playOver",
    batting: now.batting,
    batter,
    pitcher,
    ruling,
    steal: play?.steal ?? null,
    errors: play?.errors ?? [],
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
    now.teams[fielding(game)].battersFaced++;
    now.style = null;
    now.asked = now.asked.filter((mark) => mark.startsWith("half"));
    if (ruling.batter === "intentionalWalk") now.asked.push(AFTER_WALK);
  }
  const next = afterPlay(now, setup.rules);
  if (next === "goOn") return go(work, { at: "between" });
  emit(work, { type: "halfEnd", inning: now.inning, batting: now.batting });
  if (next === "halfOver") {
    startHalf(work);
    return go(work, { at: "between" });
  }
  const walkOff = now.batting === 1 && now.score[1] > now.score[0];
  emit(work, { type: "gameEnd", score: now.score, walkOff });
  game.waiting = [];
  go(work, { at: "final" });
};

const between = (work: Work): void => {
  const { game } = work;
  if (game.nextEvent === 0 || game.now.inning === 0) {
    emit(work, { type: "gameStart" });
    startHalf(work);
  }
  applyWaiting(work);
  newBatter(work);
  if (askManagers(work)) return;
  game.now.pitchNo++;
  go(work, { at: "set" });
};

const step = (work: Work, given: AskMap["pitch" | "swing"]["answer"] | null): void => {
  const { phase } = work.game;
  switch (phase.at) {
    case "between":
      return between(work);
    case "set":
      return choosePitch(work, given as PitchPlan | null);
    case "delivery":
      return deliver(work, phase);
    case "flight":
      return chooseSwing(work, phase, given as SwingAnswer | null);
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
 * Moves a game on. It stops at `until`, or sooner when someone has to answer a question.
 * The game passed in is never changed.
 */
export const advance = (
  game: Game,
  { answer, orders = [], until }: { answer?: Answer; orders?: readonly Order[]; until: StopAt },
): Advance => {
  const work = startWork(game);
  if (orders.length > 0) takeOrders(work, orders);
  let given = answer ? takeAnswer(work, answer) : null;
  while (!work.game.open && work.game.phase.at !== "final") {
    step(work, given);
    given = null;
    if (reached(until, game, work.game)) break;
  }
  return work;
};
