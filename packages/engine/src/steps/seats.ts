import type { AskKind, Game, PlayerId, Seat, Side } from "../contract";

export const seatKey = (seat: Seat): string =>
  seat.role === "manager" ? `${seat.side}:manager` : `${seat.side}:player:${seat.id}`;
export const isHeld = (game: Game, seat: Seat): boolean => game.held.includes(seatKey(seat));
export const manager = (side: Side): Seat => ({ side, role: "manager" });
export const playerSeat = (side: Side, id: PlayerId): Seat => ({ side, role: "player", id });
export const other = (side: Side): Side => (side === 0 ? 1 : 0);

/*
 * Marks in `now.asked`, which say what has been dealt with for this batter. Those that start
 * with "half" last until the sides change.
 */
/** A person has answered one of the batting team's prompts; one a batter is enough. */
export const ONCE_A_BATTER = "person";
export const AFTER_WALK = "afterWalk";
/** The steal was looked at and not worth asking about. Holds until something about it changes. */
export const NO_STEAL = "noSteal";
/** No pitch yet in this half inning. */
export const FRESH_HALF = "half:fresh";
export const markOf = (kind: AskKind): string => (kind === "shift" ? "half:shift" : kind);

export const unmark = (game: Game, ...marks: string[]): void => {
  game.now.asked = game.now.asked.filter((mark) => !marks.includes(mark));
};

/** Takes an open question back, so that it is worked out again if it still makes sense. */
export const withdraw = (game: Game): void => {
  if (!game.open) return;
  unmark(game, markOf(game.open.kind));
  game.open = null;
};
