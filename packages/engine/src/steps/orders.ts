import type { Game, Order, PlayerId, RefusalReason, Side } from "../contract";
import { isHeld, playerSeat, seatKey } from "./seats";
import { batting, emit, type Work } from "./work";

const has = <T>(list: readonly T[], item: T): boolean => list.includes(item);

export const bringIn = (
  work: Work,
  side: Side,
  out: PlayerId,
  on: PlayerId,
): RefusalReason | null => {
  const { game } = work;
  const team = game.now.teams[side];
  if (has(team.used, on)) return "alreadyUsed";
  if (!has(team.bench, on)) return "notInGame";
  const slot = team.batting.indexOf(out);
  const spot = Object.entries(team.fielders).find(([, id]) => id === out)?.[0];
  if (slot < 0 && spot === undefined) return "notInGame";
  if (slot >= 0) team.batting[slot] = on;
  if (spot !== undefined) team.fielders[spot as keyof typeof team.fielders] = on;
  team.bench = team.bench.filter((id) => id !== on);
  team.used.push(out);
  // A pinch runner takes over on the bases.
  if (batting(game) === side)
    game.now.bases = game.now.bases.map((r) =>
      r?.id === out ? { ...r, id: on } : r,
    ) as Game["now"]["bases"];
  const up = batting(game) === side && slot === team.up;
  const as = batting(game) !== side ? "field" : up ? "bat" : "run";
  emit(work, { type: "changed", side, out, in: on, as });
  return null;
};

export const changePitcher = (work: Work, side: Side, on: PlayerId): RefusalReason | null => {
  const { game } = work;
  const team = game.now.teams[side];
  if (has(team.used, on)) return "alreadyUsed";
  if (!has(team.bullpen, on)) return "notInGame";
  const out = team.fielders.P;
  const slot = team.batting.indexOf(out);
  if (slot >= 0) team.batting[slot] = on;
  team.fielders.P = on;
  team.bullpen = team.bullpen.filter((id) => id !== on);
  team.used.push(out);
  team.pitches = 0;
  team.battersFaced = 0;
  emit(work, { type: "changed", side, out, in: on, as: "pitch" });
  return null;
};

/** Orders that work at any moment. */
const applyNow = (game: Game, order: Order): boolean | RefusalReason => {
  if (order.do === "takeSeat" || order.do === "leaveSeat") {
    const key = seatKey(order.seat);
    game.held = game.held.filter((k) => k !== key);
    if (order.do === "takeSeat") game.held.push(key);
    if (order.do === "leaveSeat") {
      // The computer answers for an empty seat.
      if (game.open && seatKey(game.open.seat) === key) game.open = null;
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
  if (order.do === "substitute") return bringIn(work, order.side, order.out, order.in);
  if (order.do === "changePitcher") return changePitcher(work, order.side, order.in);
  const team = "side" in order ? work.game.now.teams[order.side] : null;
  if (!team) return null;
  if (order.do === "strategy") team.strategy = order.value;
  if (order.do === "shift") team.shift = order.on;
  if (order.do === "settings") team.settings = { ...team.settings, ...order.value };
  return null;
};

export const takeOrders = (work: Work, orders: readonly Order[]): void => {
  const { game } = work;
  for (const order of orders) {
    if (game.phase.at === "final") {
      emit(work, { type: "refused", reason: "gameOver", order });
      continue;
    }
    const done = applyNow(game, order);
    if (typeof done === "string") emit(work, { type: "refused", reason: done, order });
    else if (!done) game.waiting.push(order);
    else if (order.do === "takeSeat")
      emit(work, { type: "seat", seat: order.seat, holder: "person" });
    else if (order.do === "leaveSeat")
      emit(work, { type: "seat", seat: order.seat, holder: "computer" });
  }
  if (game.phase.at === "between") applyWaiting(work);
};

export const applyWaiting = (work: Work): void => {
  const { game } = work;
  const waiting = game.waiting;
  game.waiting = [];
  for (const order of waiting) {
    const reason = applyBetween(work, order);
    // A prompt about someone who has just left makes no sense; it is worked out again.
    if (!reason && (order.do === "substitute" || order.do === "changePitcher")) game.open = null;
    emit(work, reason ? { type: "refused", reason, order } : { type: "ordered", order });
  }
};
