import type { Hand, Launch, PitchFlight, Ratings, Strategy, SwingAnswer } from "../contract";
import { clamp, hypot, keep } from "../math";
import type { Dice } from "../random";
import { outsideBy } from "./umpire";

/**
 * What a swing comes to. A ball launched past a foul line is one a fielder may still catch: it is
 * played out, and is a foul only once it comes down.
 */
export type SwingResult = { hit: "miss" } | { hit: "foul" } | { hit: "ball"; launch: Launch };

/** `room` is how far off a swing may be and still touch the ball, `drive` metres a second. */
const STYLE: Record<Strategy, { room: number; drive: number }> = {
  balanced: { room: 1, drive: 0 },
  aggressive: { room: 0.99, drive: 0.2 },
  patient: { room: 1, drive: 0 },
  contact: { room: 1.055, drive: -0.5 },
  power: { room: 0.88, drive: 1.6 },
};
/** Protecting the plate: a short swing that touches more and hits softer. */
const SHORT = { room: 1.38, drive: -4 };
/** With two strikes everyone shortens up a little. */
const TWO_STRIKES = { room: 1.07, drive: -0.5 };
const EITHER = { room: 1, drive: 0 };

/** How far off the bat may be, up or down and to the side, in zones, and in seconds. */
const ROOM = { y: 0.525, x: 1.1, at: 0.04 };
/** Degrees the ball turns for each second the bat is early or late. */
const TURN = 4600;
/** Share of its angle that a ball hit almost straight keeps; at the lines it keeps all of it. */
const MIDDLE = 0.5;
/** How far over the middle of the ball the bat hits it hardest, in full misses. */
const LOW = 0.11;
/** What each metre a second of the pitch above or below the usual one adds to a ball hit flush. */
const PACE = { usual: 40.3, gives: 0.18 };
/** Metres a second a sinker takes off the ball, because it runs in off the thick of the bat. */
const JAMS = 1.1;
/** Degrees toward the batter's own side: any ball, one hit on top, and one hit hard in the air. */
const PULLED = { any: 3, onTop: 13, hard: 5 };
/** Degrees a ball goes up or down for each full miss: a bat over the ball beats it into the ground. */
const [UP, DOWN] = [39, 80];

export interface SwingBy {
  batter: Ratings;
  side: Hand;
  strategy: Strategy;
  strikes: number;
  /** Told to protect the plate. */
  protect: boolean;
}

/** Contact follows from when and where the bat came through, never from a hit-or-out roll. */
export const swingAt = (
  flight: PitchFlight,
  swing: Extract<SwingAnswer, { swing: true }>,
  { batter, side, strategy, strikes, protect }: SwingBy,
  dice: Dice,
): SwingResult => {
  const style = STYLE[strategy];
  const cut = protect ? SHORT : strikes === 2 ? TWO_STRIKES : EITHER;
  // The bat doesn't get all of a pitch that is out of reach.
  const room =
    style.room *
    cut.room *
    (1 + batter.contact * 0.002) *
    Math.max(0.3, 1 - Math.max(0, outsideBy(flight.spot)) * 0.95);
  const late = swing.at - flight.arrives;
  const under = (flight.spot.y - swing.aim.y) / (ROOM.y * room);
  const beside = (swing.aim.x - flight.spot.x) / (ROOM.x * room);
  const off = late / (ROOM.at * room);
  // Put this way round, a number that isn't one is a miss and never a ball with no speed.
  if (!(hypot(under, hypot(beside, off)) <= 1)) return { hit: "miss" };
  // Only a piece of it.
  if (Math.abs(under) > 0.7) return { hit: "foul" };

  const pull = side === "R" ? -1 : 1;
  // Early is pulled, late goes the other way. An inside pitch is met farther out in front.
  const turned = pull * (-late * TURN + 5 + flight.spot.x * pull * 6) + dice.normal("spray") * 8;
  // A bat over the ball drives it down, a bat under it lifts it.
  const turnsBy = under < 0 ? DOWN : UP + 44 * under;
  const angle = 15 + under * turnsBy + dice.normal("angle") * 8;
  // The hardest balls leave the bat on a line, a little lower than the one it meets squarely.
  const square = under + LOW;
  const flush = 1 - 1.05 * square * square - 0.3 * beside * beside - 0.35 * off * off;
  const speed = clamp(
    17.9 +
      (27 + PACE.gives * (flight.speed - PACE.usual)) * flush +
      batter.power * 0.12 +
      style.drive +
      cut.drive -
      (flight.kind === "sinker" ? JAMS : 0) +
      dice.normal("exit") * 5.6,
    12,
    53,
  );
  if (angle > 72 || angle < -60) return { hit: "foul" };
  // Fair balls bunch toward the middle of the field, and grounders and hard hit flies are pulled.
  // What is foul stays as foul as it was.
  const fair = Math.min(1, Math.abs(turned) / 45);
  const onTop = clamp(-under * 3, 0, 1);
  const hard = clamp((speed - 38) / 8, 0, 1) * (1 - onTop);
  const spray =
    turned * (MIDDLE + (1 - MIDDLE) * fair) +
    pull * (PULLED.any + PULLED.onTop * onTop + PULLED.hard * hard) * (1 - fair * fair);
  // High enough and near enough to be caught, or just a foul.
  const beyond = Math.abs(spray) > 45;
  if (beyond && (angle < 25 || Math.abs(spray) > 100)) return { hit: "foul" };
  return {
    hit: "ball",
    launch: { speed: keep(speed, 2), angle: keep(angle, 2), spray: keep(spray, 2) },
  };
};

export const buntAt = (flight: PitchFlight, batter: Ratings, dice: Dice): SwingResult => {
  const reach = hypot(flight.spot.x, flight.spot.y);
  const roll = dice.chance("bunt") + Math.max(0, reach - 1) * 0.4 - batter.contact * 0.005;
  if (roll > 0.92) return { hit: "miss" };
  if (roll > 0.68) return { hit: "foul" };
  return {
    hit: "ball",
    launch: {
      speed: keep(11 + dice.normal("exit") * 2, 2),
      angle: roll > 0.62 ? 50 : -20,
      spray: dice.chance("spray") < 0.5 ? -32 : 32,
    },
  };
};
