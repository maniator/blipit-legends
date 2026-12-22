import type { Game, PlayerId, Seat, Side } from "../contract";

export const seatKey = (seat: Seat): string =>
  seat.role === "manager" ? `${seat.side}:manager` : `${seat.side}:player:${seat.id}`;
export const isHeld = (game: Game, seat: Seat): boolean => game.held.includes(seatKey(seat));
export const manager = (side: Side): Seat => ({ side, role: "manager" });
export const playerSeat = (side: Side, id: PlayerId): Seat => ({ side, role: "player", id });
export const other = (side: Side): Side => (side === 0 ? 1 : 0);
