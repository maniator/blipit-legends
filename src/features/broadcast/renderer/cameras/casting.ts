import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, dugoutSpot, yawToward } from "@feat/broadcast/field/geometry";
import { sampleActor, sampleBall, sampleRoot, toWorld } from "@feat/broadcast/timeline/sampling";
import type { PlayScript, Shot } from "@feat/broadcast/timeline/types";

import type { Station } from "./stations";
import { CAMERAS, STATIONS } from "./stations";

/**
 * Chooses which of the park's cameras takes a picture, the way a director looks along the row of
 * monitors: whoever sees the face, with nobody standing in the way, and not the camera that is
 * on the air already.
 */

const LOOKS = 7;
/** Half of a body in the way, and half of what it must not hide at the subject, metres. */
const BODY = 0.34;
const IN_THE_WAY = 0.36;
/** Metres round the middle of a crowd in which people are the picture and not in its way. */
const CROWD = 5;
/** Half a dugout, which more people can stand in front of. */
const GROUP = 2.2;
const HEAD = 2;
/** Turned farther than this from the camera, a face starts to disappear, radians. */
const THREE_QUARTER = 0.95;
/** From a well, a dugout on the same side hides whatever is seen past its middle this close by. */
const DUGOUT_WALL = 4;
/** Seats nearer than this are the camera's own surroundings, metres. */
const NEXT_DOOR = 25;
/** From the wells, walls hide the seats beyond these: behind the plate and in the outfield. */
const FROM_THE_WELLS = { nearest: 15, farthest: -60 };

const COST = {
  blocked: 9,
  turned: 1,
  order: 0.12,
  again: 0.7,
  askew: 5,
  sameSide: 0.5,
  /** A replay from the camera that had it live, or from right beside it. */
  seen: 6,
  /** Looking down on a base through the top edge of the net in front of the camera. */
  throughNet: 12,
};
/** Metres between two cameras that show the same picture. */
const BESIDE = 8;

const angleBetween = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

interface Look {
  at: GroundPoint;
  yaw: number | null;
  /** Everyone else who is on the field at that moment. */
  others: GroundPoint[];
}

/** People celebrating together. */
const isParty = ({ kind }: Shot): boolean => kind === "gathering" || kind === "greeting";

const looksAt = (script: PlayScript, shot: Shot, until: number): Look[] => {
  const end = Math.min(until, script.duration, shot.t + 12);
  const subject = script.actors.find(({ role }) => role === shot.subject);
  const seats = shot.kind === "dugout" || shot.kind === "crowd";
  const place = shot.focus ?? (seats ? dugoutSpot(script.event.battingTeam) : null);
  const looks: Look[] = [];
  for (let i = 0; i < LOOKS; i++) {
    const t = shot.t + (Math.max(0, end - shot.t) * (i + 0.5)) / LOOKS;
    const bodies = script.actors
      // People on a bench are in nobody's way.
      .filter(({ role, visible }) => {
        const away = role.startsWith("bench_") && role !== shot.subject;
        return !away && t >= visible[0] && t <= visible[1];
      })
      .map((track) => {
        // Where the person the shot is about really stands, stepping out and all. For everyone
        // else the spot will do, which is many times quicker to find.
        if (track !== subject) return { track, at: sampleRoot(track, t).at, yaw: 0 };
        const { root, scale, pose } = sampleActor(track, t);
        const [x, , z] = toWorld(root, scale, pose.pelvis);
        return { track, at: [x, z] as const, yaw: root.yaw };
      });
    const mine = bodies.find(({ track }) => track === subject);
    const ball = shot.subject === "ball" ? sampleBall(script, t) : null;
    const at = mine?.at ?? (ball ? ([ball[0], ball[2]] as const) : place);
    if (!at) continue;
    const others = bodies
      .filter(({ track }) => track !== subject)
      .map((body) => body.at)
      .filter((other) => !isParty(shot) || distance(other, at) > CROWD);
    looks.push({ at, yaw: mine ? mine.yaw : null, others });
  }
  return looks;
};

/** Share of `looks` in which somebody hides the subject from a camera. */
export const blockedShare = (
  station: Station,
  looks: readonly Pick<Look, "at" | "others">[],
  margin = IN_THE_WAY,
): number => {
  if (!looks.length) return 0;
  const [cx, height, cz] = STATIONS[station];
  const hidden = looks.filter(({ at, others }) => {
    const metres = Math.hypot(at[0] - cx, at[1] - cz);
    const [dx, dz] = [(at[0] - cx) / metres, (at[1] - cz) / metres];
    return others.some(([x, z]) => {
      const along = (x - cx) * dx + (z - cz) * dz;
      if (along < 0.5 || along > metres - 0.25) return false;
      const aside = Math.abs((x - cx) * dz - (z - cz) * dx);
      const line = height + ((1.3 - height) * along) / metres;
      return line < HEAD && aside < BODY + (margin * along) / metres;
    });
  });
  return hidden.length / looks.length;
};

/** Share of `looks` in which the dugout beside a low camera hides the subject. */
export const walledShare = (station: Station, looks: readonly Pick<Look, "at">[]): number => {
  if (!station.startsWith("low_") || !looks.length) return 0;
  const [cx, , cz] = STATIONS[station];
  const wall = dugoutSpot(cx > 0 ? 1 : 0);
  const hidden = looks.filter(({ at }) => {
    const metres = distance([cx, cz], at);
    const [dx, dz] = [(at[0] - cx) / metres, (at[1] - cz) / metres];
    const [x, z] = [wall[0] - cx, wall[1] - cz];
    const along = x * dx + z * dz;
    return along > 0 && along < metres && Math.abs(x * dz - z * dx) < DUGOUT_WALL;
  });
  return hidden.length / looks.length;
};

interface Bench {
  looks: Look[];
  /** Place in the list of cameras for this kind of picture. */
  order: number;
  previous: Station | null;
  /** Cameras that already showed this moment live. */
  live: readonly Station[];
}

const apart = (a: Station, b: Station): number =>
  Math.hypot(...STATIONS[a].map((v, axis) => v - STATIONS[b][axis]));

const costOf = (station: Station, shot: Shot, { looks, order, previous, live }: Bench): number => {
  const [cx, , cz] = STATIONS[station];
  const place = shot.kind === "crowd" || shot.kind === "dugout" || isParty(shot);
  let cost = order * COST.order + (station === previous ? COST.again : 0);
  if (live.some((other) => apart(other, station) < BESIDE)) cost += COST.seen;
  // A player passing in front of the stands only adds depth.
  if (shot.kind !== "crowd")
    cost += COST.blocked * blockedShare(station, looks, place ? GROUP : IN_THE_WAY);
  cost += COST.blocked * walledShare(station, looks);
  for (const { at, yaw } of looks) {
    const share = 1 / looks.length;
    if (yaw !== null)
      cost +=
        COST.turned *
        share *
        Math.max(0, angleBetween(yaw, yawToward(at, [cx, cz])) - THREE_QUARTER);
    if (place) {
      // Stands and dugouts face the infield: look into them, not along them.
      const away = Math.hypot(at[0] - cx, at[1] - cz) * Math.hypot(at[0], at[1] + 20);
      const into = ((at[0] - cx) * at[0] + (at[1] - cz) * (at[1] + 20)) / away;
      const near = Math.hypot(at[0] - cx, at[1] - cz) < NEXT_DOOR;
      const { nearest, farthest } = FROM_THE_WELLS;
      const hidden = station.startsWith("low_") && (at[1] > nearest || at[1] < farthest);
      cost += COST.askew * share * (near || hidden ? 2 : Math.max(0, 0.6 - into));
    }
    // From across the field, a fielder coming in and throwing faces the camera.
    if (station.startsWith("high_") && at[0] * cx > 0) {
      const corner = shot.kind === "infield_high" && Math.abs(at[0]) > 10;
      cost += (corner ? COST.throughNet : COST.sameSide) * share;
    }
  }
  return cost;
};

/** The camera for one picture on its own. */
export const castShot = (
  script: PlayScript,
  shot: Shot,
  {
    until,
    previous = null,
    live = [],
  }: { until: number; previous?: Station | null; live?: readonly Station[] },
): Station | undefined => {
  const cameras = CAMERAS[shot.kind];
  if (!cameras || cameras.length === 1) return cameras?.[0];
  const looks = looksAt(script, shot, until);
  const costs = cameras.map((station, order) =>
    costOf(station, shot, { looks, order, previous, live }),
  );
  return cameras[costs.indexOf(Math.min(...costs))];
};

const plans = new WeakMap<PlayScript, (Station | undefined)[]>();

/**
 * The camera of one of a script's own shots. Cast as the play gets there, so that the start of a
 * play does not have to wait for all of them.
 */
export const castPlanned = (script: PlayScript, index: number): Station | undefined => {
  let plan = plans.get(script);
  if (!plan) plans.set(script, (plan = []));
  while (plan.length <= index) {
    const i = plan.length;
    const until = script.shots[i + 1]?.t ?? script.duration;
    plan.push(castShot(script, script.shots[i], { until, previous: plan[i - 1] ?? null }));
  }
  return plan[index];
};

/** The camera for a moment seen again: somewhere other than where it was seen from live. */
export const castReplay = (script: PlayScript, shot: Shot, until: number): Station | undefined => {
  const live = script.shots.flatMap(({ t }, i) =>
    t < until && (script.shots[i + 1]?.t ?? Infinity) > shot.t
      ? (castPlanned(script, i) ?? [])
      : [],
  );
  return castShot(script, shot, { until, live });
};
