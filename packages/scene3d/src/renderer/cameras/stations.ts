import type { Vec3 } from "../../field/geometry";
import type { ShotKind } from "../../timeline/types";

/**
 * Where a ballpark has cameras. A baseball telecast works from a handful of fixed places outside
 * the field of play and reaches the players with long lenses; nobody films from the grass. That
 * is most of what makes a picture read as television: flattened distances, soft backgrounds and
 * the same few viewpoints all night. See docs/broadcast/directing.md.
 */
export const STATIONS = {
  /** Beyond second base, a little toward left field: the pitching shot. */
  center: [-7.5, 9.5, -114],
  /** Its neighbour with the longest lens in the park, for faces at the plate. */
  tight_center: [-11, 8, -113],
  /**
   * Under it, for a pitch on its way. From higher up the hand is below the zone in the picture, and
   * every pitch looks lobbed. Any lower, the umpire at second gets in the way.
   */
  low_center: [-11, 5.5, -113],
  /** Press level behind home plate: follows every ball in play. Looks over the backstop net. */
  high_home: [0, 17.5, 35.4],
  /** Upper deck front, up either line. */
  high_first: [30, 16.5, 19],
  high_third: [-30, 16.5, 19],
  /** In the wells at the outfield end of each dugout, at a crouching operator's eye. */
  low_first: [29.3, 1.65, -6],
  low_third: [-29.3, 1.65, -6],
  /** In the wall behind the plate, off to one side of the umpire. */
  low_home: [5.4, 1.9, 16.4],
} as const satisfies Record<string, Vec3>;

export type Station = keyof typeof STATIONS;

const SIDES = ["low_first", "low_third"] as const;
/** The one up high is for when somebody stands in the way of all the others. */
const FACES: readonly Station[] = [...SIDES, "low_home", "tight_center", "high_home"];

/** Cameras that can take each picture, first choice first. Pictures missing here have one place. */
export const CAMERAS: Partial<Record<ShotKind, readonly Station[]>> = {
  center_field: ["center"],
  plate_zone: ["low_center"],
  batter_close: [...SIDES, "tight_center"],
  first_base_side: ["low_first"],
  third_base_side: ["low_third"],
  pitcher_close: ["low_home", ...SIDES],
  pitcher_profile: SIDES,
  player_close: FACES,
  face_close: FACES,
  mound_visit: [...SIDES, "low_home"],
  runner: [...SIDES, "high_home"],
  infield_action: ["high_home"],
  outfield_track: ["high_home"],
  infield_high: ["high_first", "high_third"],
  outfield_high: ["high_first", "high_third"],
  dugout: [...SIDES, "tight_center"],
  gathering: SIDES,
  greeting: SIDES,
  crowd: [...SIDES, "tight_center", "high_home"],
  holding_runner: ["low_third"],
  throwing_line: SIDES,
};
