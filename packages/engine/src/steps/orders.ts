import type { Game, Order, PlayerId, RefusalReason, Side } from "../contract";
import { stealChance } from "./forecast";
import {
  FRESH_HALF,
  isHeld,
  manager,
  markOf,
  NO_STEAL,
  ONCE_A_BATTER,
  playerSeat,
  seatKey,
  unmark,
  withdraw,
} from "./seats";
import { batting, emit, fielding, type Work } from "./work";

type By = "person" | "computer";

const has = <T>(list: readonly T[], item: T): boolean => list.includes(item);

/** A new player on a bag takes over the run, but not the order to steal. */
const takeOverRunner = (game: Game, out: PlayerId, on: PlayerId): boolean => {
  const { now } = game;
  if (!now.bases.some((r) => r?.id === out)) return false;
  now.bases = now.bases.map((r) => (r?.id === out ? { ...r, id: on } : r)) as typeof now.bases;
  if (now.going === out) now.going = null;
  // Someone else's legs are a new question, even if this batter's one prompt was used.
  unmark(game, markOf("steal"), ONCE_A_BATTER);
  return true;
};

const newArm = (team: Game["now"]["teams"][number]): void => {
  team.pitches = 0;
  team.battersFaced = 0;
  team.allowed = 0;
};

/** The batter hasn't seen this arm yet, and a chance to steal was for the one that left. */
const freshLook = (game: Game, on: PlayerId): void => {
  game.now.thrown = [];
  // The runner who starts an extra inning on second is on whoever throws its first pitch.
  if (has(game.now.asked, FRESH_HALF))
    for (const runner of game.now.bases) if (runner) runner.pitcher = on;
  if (!game.now.going) return;
  game.now.going = null;
  unmark(game, markOf("steal"), ONCE_A_BATTER);
};

export const bringIn = (
  work: Work,
  side: Side,
  out: PlayerId,
  on: PlayerId,
  by: By,
): RefusalReason | null => {
  const { game } = work;
  const team = game.now.teams[side];
  if (has(team.used, on)) return "alreadyUsed";
  if (!has(team.bench, on)) return "notInGame";
  const slot = team.batting.indexOf(out);
  const spot = Object.entries(team.fielders).find(([, id]) => id === out)?.[0];
  if (slot < 0 && spot === undefined) return "notInGame";
  const atBat = batting(game) === side;
  // A pinch hitter may bat for the pitcher. In the field the mound belongs to relievers.
  if (spot === "P" && (!atBat || slot < 0) && team.bullpen.length > 0) return "notAPitcher";
  if (slot >= 0) team.batting[slot] = on;
  if (spot !== undefined) team.fielders[spot as keyof typeof team.fielders] = on;
  if (spot === "P") {
    newArm(team);
    if (!atBat) freshLook(game, on);
  }
  team.bench = team.bench.filter((id) => id !== on);
  team.used.push(out);
  const ran = atBat && takeOverRunner(game, out, on);
  // Other people are another race.
  unmark(game, NO_STEAL);
  if (atBat && slot === team.up) {
    // Signs and styles were for the batter who left.
    game.now.style = null;
    game.now.order = null;
    game.now.thrown = [];
  }
  emit(work, {
    type: "changed",
    side,
    out,
    in: on,
    as: !atBat ? "field" : ran ? "run" : "bat",
    by,
    stays: false,
  });
  return null;
};

export const isPitcher = (game: Game, side: Side, id: PlayerId): boolean => {
  const sheet = game.setup.teams[side];
  return id === sheet.startingPitcher || sheet.bullpen.includes(id);
};

export const changePitcher = (
  work: Work,
  side: Side,
  on: PlayerId,
  by: By,
): RefusalReason | null => {
  const { game } = work;
  const team = game.now.teams[side];
  if (has(team.used, on)) return "alreadyUsed";
  if (!has(team.bullpen, on)) return "notInGame";
  const out = team.fielders.P;
  const slot = team.batting.indexOf(out);
  // A pitcher who is also the designated hitter goes on batting.
  const stays = slot >= 0 && game.setup.teams[side].lineup[slot]!.spot === "DH";
  team.fielders.P = on;
  team.bullpen = team.bullpen.filter((id) => id !== on);
  newArm(team);
  if (!stays) {
    if (slot >= 0) team.batting[slot] = on;
    team.used.push(out);
    takeOverRunner(game, out, on);
    if (side === batting(game) && slot === team.up) {
      game.now.style = game.now.order = null;
      game.now.thrown = [];
    }
  }
  if (side === fielding(game)) freshLook(game, on);
  unmark(game, NO_STEAL);
  emit(work, { type: "changed", side, out, in: on, as: "pitch", by, stays });
  return null;
};

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const BAGS: unknown[] = [1, 2, 3, 4];
const STYLES: unknown[] = ["balanced", "aggressive", "patient", "contact", "power"];
const ON_OFF: unknown[] = ["steal", "bunt", "intentionalWalk", "pinchHitter", "shift"];
const SHARES: unknown[] = ["stealAt", "computerStealAt", "quickHook"];

const isObject = (value: unknown): boolean => value !== null && typeof value === "object";
const isSide = (value: unknown): boolean => value === 0 || value === 1;
const isOn = (game: Game, side: Side, id: PlayerId): boolean =>
  Object.keys(game.setup.teams[side].players).includes(id);

/** Is this something the engine can act on? Orders come from outside, so nothing is trusted. */
const isSound = (game: Game, order: Order): boolean => {
  if (!isObject(order)) return false;
  if (order.do === "takeSeat" || order.do === "leaveSeat") {
    const { seat } = order;
    if (!isObject(seat) || !isSide(seat.side)) return false;
    return seat.role === "manager" || (seat.role === "player" && isOn(game, seat.side, seat.id));
  }
  if (!isSide(order.side)) return false;
  switch (order.do) {
    case "substitute":
      return isOn(game, order.side, order.out) && isOn(game, order.side, order.in);
    case "changePitcher":
      return isOn(game, order.side, order.in);
    case "strategy":
      return STYLES.includes(order.value);
    case "shift":
      return typeof order.on === "boolean";
    case "settings":
      if (!isObject(order.value)) return false;
      return Object.entries(order.value).every(([name, value]) =>
        ON_OFF.includes(name)
          ? typeof value === "boolean"
          : SHARES.includes(name) && isNumber(value) && value >= 0 && value <= 1,
      );
    case "run":
      return ["hold", "advance", "retreat"].includes(order.intent?.do);
    case "field": {
      const { intent } = order;
      if (intent?.do === "leap") return true;
      if (intent?.do === "go" || intent?.do === "dive")
        return Array.isArray(intent.to) && intent.to.length === 2 && intent.to.every(isNumber);
      if (intent?.do === "cover") return BAGS.includes(intent.bag);
      if (intent?.do === "throw")
        return (
          BAGS.includes(intent.to) ||
          (intent.to !== order.id &&
            Object.values(game.now.teams[order.side].fielders).some((id) => id === intent.to))
        );
      return intent?.do === "hold";
    }
    default:
      return false;
  }
};

/** Orders that work at any moment. */
const applyNow = (game: Game, order: Order): boolean | RefusalReason => {
  if (order.do === "takeSeat" || order.do === "leaveSeat") {
    const key = seatKey(order.seat);
    game.held = game.held.filter((k) => k !== key);
    if (order.do === "takeSeat") game.held.push(key);
    // The computer and a person don't ask for the same chance.
    unmark(game, NO_STEAL);
    if (order.do === "leaveSeat") {
      // The computer answers for an empty seat.
      if (game.open && seatKey(game.open.seat) === key) withdraw(game);
      if (order.seat.role === "player" && game.phase.at === "live")
        delete game.phase.play.control[order.seat.id];
    }
    return true;
  }
  if (order.do === "field" || order.do === "run") {
    if (!isHeld(game, playerSeat(order.side, order.id))) return "seatNotHeld";
    if (game.phase.at !== "live") return "ballIsDead";
    const { play } = game.phase;
    const there =
      order.do === "field"
        ? play.fielders.some((f) => f.id === order.id)
        : play.runners.some((r) => r.id === order.id && r.done === null);
    if (!there) return "notInGame";
    play.control[order.id] = { tick: play.tick, intent: order.intent };
    return true;
  }
  return false;
};

/** Orders that have to wait until the ball is dead. */
const applyBetween = (work: Work, order: Order): RefusalReason | null => {
  if (order.do === "substitute") return bringIn(work, order.side, order.out, order.in, "person");
  if (order.do === "changePitcher") return changePitcher(work, order.side, order.in, "person");
  const team = "side" in order ? work.game.now.teams[order.side] : null;
  if (!team) return null;
  if (order.do === "strategy") {
    // The computer picks a style for every batter of the teams it runs.
    if (!isHeld(work.game, manager(order.side))) return "seatNotHeld";
    team.strategy = order.value;
  }
  if (order.do === "shift") team.shift = order.on;
  if (order.do === "settings") team.settings = { ...team.settings, ...order.value };
  return null;
};

/**
 * A steal the manager is thinking about stays open when someone is replaced or the strategy changes, at
 * the chance that the runner now on that base has, even one that wouldn't have been asked about. True if it did.
 */
const askAboutStealAgain = (work: Work): boolean => {
  const { game } = work;
  const { open } = game;
  if (open?.kind !== "steal") return false;
  const runner = game.now.bases[open.context.to - 2]?.id;
  if (runner === undefined) return false;
  const context = { ...open.context, runner, chance: stealChance(game, runner) };
  game.open = { ...open, id: `q${game.nextEvent}`, context };
  unmark(game, markOf("steal"));
  game.now.asked.push(markOf("steal"));
  emit(work, { type: "asked", question: game.open });
  return true;
};

export const takeOrders = (work: Work, orders: readonly Order[]): void => {
  const { game } = work;
  for (const order of orders) {
    if (game.phase.at === "final") {
      emit(work, { type: "refused", reason: "gameOver", order });
      continue;
    }
    const done = isSound(game, order) ? applyNow(game, order) : "notAnOption";
    if (typeof done === "string") emit(work, { type: "refused", reason: done, order });
    else if (!done) game.waiting.push(order);
    else if (order.do === "takeSeat")
      emit(work, { type: "seat", seat: order.seat, holder: "person" });
    else if (order.do === "leaveSeat")
      emit(work, { type: "seat", seat: order.seat, holder: "computer" });
    else emit(work, { type: "ordered", order });
  }
  if (game.phase.at === "between") applyWaiting(work);
};

/** Nothing can be done with these any more. */
export const refuseWaiting = (work: Work): void => {
  for (const order of work.game.waiting) emit(work, { type: "refused", reason: "gameOver", order });
  work.game.waiting = [];
};

export const applyWaiting = (work: Work): void => {
  const { game } = work;
  const waiting = game.waiting;
  game.waiting = [];
  for (const order of waiting) {
    if (order.do === "changePitcher" && batting(game) === order.side) {
      // Someone is batting or running for the pitcher: the new one comes in with the next half.
      if (!isPitcher(game, order.side, game.now.teams[order.side].fielders.P)) {
        game.waiting.push(order);
        continue;
      }
    }
    const before = game.now.teams[batting(game)].strategy;
    const reason = applyBetween(work, order);
    // With other people or other settings a steal may be worth asking about after all.
    if (!reason) unmark(game, NO_STEAL);
    // A prompt about someone who has just left makes no sense; it is worked out again.
    if (!reason && (order.do === "substitute" || order.do === "changePitcher"))
      if (!askAboutStealAgain(work)) withdraw(game);
    // Another strategy is another lead, and so another chance.
    if (order.do === "strategy" && game.now.teams[batting(game)].strategy !== before)
      askAboutStealAgain(work);
    emit(work, reason ? { type: "refused", reason, order } : { type: "ordered", order });
  }
};
