import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { PlayEvent, RecordedPitch } from "@feat/gameplay/context/playEvents";

/** Metres a second of the barrel on its way through the hitting area. */
const BARREL_SPEED = 33;
/** Metres in front of the usual place to meet a ball, and behind it, that a hitter still reaches. */
const REACHES = { front: 0.45, back: 0.4 };

export const recordedPitchOf = (event: PlayEvent): RecordedPitch | null =>
  (event.kind === "pitch" && event.recorded) || null;

/** The bat touched it. */
export const wasHit = ({ call }: RecordedPitch): boolean => call === "foul" || call === "inPlay";

/** Seconds the bat came through late, or early when negative. Unknown for a bunt: none. */
export const lateness = ({ flight, swing }: RecordedPitch): number =>
  swing.swing === true ? swing.at - flight.arrives : 0;

/**
 * Seconds after the ball gets to the usual place to meet it that it meets the bat. A hitter who
 * is early finds it farther out in front, and one who is late deeper: ball and barrel go toward
 * each other, so each makes up its share of the difference.
 */
export const meetsAfter = (recorded: RecordedPitch): number => {
  const { speed } = recorded.flight;
  const after = (lateness(recorded) * BARREL_SPEED) / (speed + BARREL_SPEED);
  return Math.max(-REACHES.front / speed, Math.min(REACHES.back / speed, after));
};

/** Share of the strike zone's half height by which a bat that is off only gets a piece. */
const PIECE = 0.37;
/** Degrees off the bat for a ball hit square, and up to which each more counts. */
const SQUARE = { angle: 12, full: 45 };

/**
 * Where on the ball the bat gets it: 1 all the way under, -1 on top of it. The way it leaves the
 * bat says it best; for a foul nobody says more about, how far the bat was off.
 */
export const underneath = ({ flight, swing, launch }: RecordedPitch): number => {
  if (!launch && swing.swing !== true) return 0;
  const share = launch
    ? (launch.angle - SQUARE.angle) / SQUARE.full
    : swing.swing === true
      ? (flight.spot.y - swing.aim.y) / PIECE
      : 0;
  return Math.max(-1, Math.min(1, share));
};

/** Seconds early or late at which a ball is pulled, or goes the other way, as far as it can. */
const FULLY = 0.02;
/** Degrees from center field to a line. */
const LINE = 45;
/**
 * 1 for a barrel all the way round, -1 for one that trails: as the ball went, or as the timing
 * says when nobody recorded that. `hands` is the side of the plate the batter stands on.
 */
export const pulled = (recorded: RecordedPitch, hands: number): number => {
  const share = recorded.launch
    ? (recorded.launch.spray * hands) / LINE
    : -lateness(recorded) / FULLY;
  return Math.max(-1, Math.min(1, share));
};

/** Metres between the middles of a bat and a ball that anybody can see is a miss. */
const DAYLIGHT = 0.13;
/** Metres above the ground that a swung barrel still clears it. */
const LOWEST_BAT = 0.12;
/** How much a swung bat drops from the hands to the barrel, for each metre along it. */
const DROP = 0.5;
/**
 * How a bat that is going to miss clears the ball: over or under it, by at least a little. The bat
 * slopes up to the hands, so a ball inside the barrel meets a higher part of it. `hands` is the
 * side of the plate the batter stands on, -1 or 1.
 */
export const clearOf = (aim: Vec3, ball: Vec3, hands: number): Vec3 => {
  const rise = DROP * Math.max(0, (ball[0] - aim[0]) * hands);
  const up = aim[1] + rise - ball[1];
  if (Math.abs(up) >= DAYLIGHT) return aim;
  const below = ball[1] - rise - DAYLIGHT;
  // No room under a ball in the dirt.
  const height = up < 0 && below > LOWEST_BAT ? below : ball[1] - rise + DAYLIGHT;
  return [aim[0], height, aim[2]];
};
