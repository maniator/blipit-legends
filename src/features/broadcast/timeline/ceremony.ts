import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { bullpenSpot, distance, dugoutSpot, yawToward } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import type {
  PinchRunnerEvent,
  PlayEvent,
  ShiftEvent,
  SubstitutionEvent,
} from "@feat/gameplay/context/playEvents";

import { sendOff } from "./assemble";
import { besideBag, headIn } from "./baserunning";
import { battingSide, helmetOf, pitchingHand } from "./cast";
import {
  behindRail,
  isBelow,
  lastPart,
  wayFromSeat,
  wayHome,
  wayIn,
  wayOff,
  wayOut,
} from "./dugoutWay";
import { spotAt } from "./keepApart";
import { routeLength, travel } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage, StagePlayer } from "./stage";
import { castFor, fieldSpot, leadOff, matchStage } from "./stage";
import type { Pacing } from "./types";

type Shown = Exclude<Pacing, "instant">;
const LENGTH: Record<Shown, { change: number; pinch: number; shift: number }> = {
  realistic: { change: 24, pinch: 11.4, shift: 4 },
  brisk: { change: 9, pinch: 5, shift: 2.5 },
  fast: { change: 3, pinch: 2, shift: 1.2 },
};

/** Before any picture, for people who have a part in the play but are not to be seen. */
const NEVER = -1;
/** Roles of people who were in the field, or walking off it, in the last script. */
const FIELDED = /^([A-Z0-9]{1,2}|exit_\d+)$/;

/** Metres from an opening in the rail at which somebody would stand in the way. */
const AT_THE_DOOR = 2.5;

/** Puts people where the last script left them, or at their posts if there was none. */
export const holdStage = (draft: ScriptDraft, event: PlayEvent, stage: Stage | null): void => {
  const cast = castFor(event.before);
  const matched = stage && matchStage(cast, stage);
  const origins = matched?.origins;
  const goingIn: StagePlayer[] = [];
  for (const member of cast) {
    const from = origins?.get(member.role);
    // Between halves the next hitters are still on their way in from the field, like the rest.
    const comesIn = from && member.team === event.before.atBat && FIELDED.test(from.role);
    // And whoever takes the field next is inside, or about to be, not standing in the door.
    const inside =
      from &&
      member.team !== event.before.atBat &&
      !from.role.startsWith("bench_") &&
      (behindRail(from.at, from.team) ||
        (["batter", "exit_0"] as const).some(
          (role) => distance(from.at, wayIn(from.team, role)[0]) < AT_THE_DOOR,
        ));
    const goesIn = comesIn || (inside && member.role !== "P" && !isBelow(from.at, from.team));
    if (goesIn) goingIn.push(from);
    const was = goesIn || (inside && member.role !== "P") ? undefined : from;
    const away = stage && !was;
    const actor = draft.add({
      ...member,
      // Seen on the way in already, under another role.
      playerId: goesIn ? null : member.playerId,
      at: from?.at ?? (away ? wayOut(member.team!, member.role)[0] : member.at),
      yaw: from?.yaw ?? member.yaw,
      idle: "stand",
    });
    // Still inside, and never all on one spot: only whoever has the ball has to be somewhere.
    if (away && member.role !== "P") actor.hide(NEVER);
  }
  // Whoever was still on the way off keeps walking.
  const arrivals = new Map<string, number[]>();
  const posts = [...draft.actors.values()]
    .filter(({ track }) => track.visible[1] > 0)
    .map((actor) => actor.where(0).at);
  [...(matched?.leaving ?? []), ...goingIn].forEach((player, index) =>
    sendOff(draft, player, { index, gone: Infinity, edits: false, others: posts, arrivals }),
  );
};

/** A reliever jogs in from the bullpen as the old pitcher walks off. */
export const changePitcher = (
  draft: ScriptDraft,
  event: SubstitutionEvent,
  pacing: Shown,
): number => {
  const seconds = LENGTH[pacing].change;
  // Sides may not have changed over yet: only show the walk if the team is in the field.
  const old = draft.actors.get("P");
  const pen = bullpenSpot(event.team);
  const mound: GroundPoint = [0.9, -17.6];
  const run = distance(pen, mound);
  const k = Math.min(1, (seconds * 0.7 * 5.2) / run);
  const at: GroundPoint = [mound[0] + (pen[0] - mound[0]) * k, mound[1] + (pen[1] - mound[1]) * k];
  if (old && old.track.playerId === event.outId)
    headIn(draft, "P", { t: seconds * 0.15, team: event.team });
  const reliever = draft.add({
    role: "relief",
    team: event.team,
    playerId: event.inId,
    at,
    yaw: yawToward(at, mound),
    side: pitchingHand(event.after, event.team, event.inId),
    equipment: { glove: "field", head: "cap" },
    idle: "jog",
  });
  reliever.go({ t0: 0.2, t1: seconds * 0.85, via: [mound], yaw: 0 });
  draft.cue({ t: 0.3, kind: "organ", piece: "pitching_change", maxDuration: seconds - 1 });
  draft.shot({ t: 0, kind: "mound_visit", subject: "P" });
  draft.shot({ t: seconds * 0.35, kind: "runner", subject: "relief" });
  draft.revealAt = Math.min(1.5, seconds * 0.2);
  return seconds;
};

/** Metres a second with a bat in hand and nobody hurrying. */
const STROLL = 1.7;
/** And of whoever walks off, as in `headIn`. */
const WALK_OFF = 2;
/** Where the hitter who goes back passes the one coming out, across the field and toward home. */
const PASSING = [13.5, 0.6] as const;
/** Seconds the one coming out is through the door before the other gets to it. */
const AHEAD = 2.5;

/** Metres somebody at the door leaves whoever comes in, and seconds they wait for them at most. */
const DOOR_ROOM = 0.8;
const PATIENCE = 4;
/** Seconds between two people going in by the same door. */
const NEXT_IN = 1.6;
/** Metres two people keep between them as one takes the other's place. */
const ELBOW_ROOM = 1.3;
/** Metres toward the plate from the usual way out, for hitters who would meet somebody on it. */
const STEPS_OUT = [0, 0.8, 1.2, 1.6, 2.4, 3.2, 4];

/**
 * Whoever is still on the way off from the last play goes in by the door that the new hitter comes
 * out of: after them, past them on the grass and one by one. `gone` is when the hitter who was
 * replaced is through it.
 */
const letThrough = (
  draft: ScriptDraft,
  team: 0 | 1,
  { by, out, gone }: { by: GroundPoint; out: number; gone: number },
): void => {
  const way = wayOff(team, "batter");
  const [outside] = way;
  const below = way[way.length - 1];
  const late = [...draft.actors.values()].filter(({ track, arrival }) => {
    const end = track.path[track.path.length - 1].at;
    const sameDoor = track.role.startsWith("exit_") && distance(end, below) < 0.1;
    return track.team === team && sameDoor && arrival > out - 1;
  });
  const fielders = [...draft.actors.values()]
    .filter(({ track }) => track.team === 1 - team && track.visible[1] > 0)
    .map((actor) => actor.where(0).at);
  late.forEach(({ track }, i) => {
    const [{ at, yaw = yawToward(at, by) }] = track.path;
    if (distance(at, outside) < distance(by, outside)) return;
    const { role, playerId, throws, equipment } = track;
    const side = throws;
    const actor = draft.add({
      role,
      team,
      playerId,
      at,
      yaw,
      side,
      throws,
      equipment,
      idle: "stand",
    });
    const round = fielders.map((post) => stepRound(at, by, post)).find((steps) => steps.length);
    const via = [...(round ?? []), by, ...way];
    const seconds = routeLength([at, ...via]) / WALK_OFF;
    const t0 = Math.max(0.1, Math.max(out + AHEAD, gone) + NEXT_IN * (i + 1) - seconds);
    actor.go({ t0, t1: t0 + seconds, via });
    actor.hide(t0 + seconds);
  });
};

/** Seconds a hitter stays inside for a teammate who is all but through the door. */
const waitInside = (
  draft: ScriptDraft,
  route: GroundPoint[],
  { walk, by }: { walk: number; by: GroundPoint },
): number => {
  const keys = travel(route, { t0: 0, t1: walk })?.keys;
  const [outside] = wayIn(route[0][0] < 0 ? 0 : 1, "batter");
  const near = [...draft.actors.values()].filter(({ track: { role, path, visible } }) => {
    const close = distance(path[0].at, outside) < distance(by, outside);
    return role.startsWith("exit_") && close && visible[1] < PATIENCE + 1;
  });
  if (!keys) return 0;
  const meets = (wait: number): boolean =>
    near.some(({ track: { path, visible } }) => {
      for (let t = wait; t < visible[1]; t += 0.1)
        if (distance(spotAt(path, t), spotAt(keys, t - wait)) < DOOR_ROOM) return true;
      return false;
    });
  let wait = 0;
  while (wait < PATIENCE && meets(wait)) wait += 0.25;
  return wait;
};

/** The way out, moved toward the plate as little as it takes to leave everybody the most room. */
const clearWay = (draft: ScriptDraft, way: GroundPoint[], walk: number): GroundPoint[] => {
  const ways = STEPS_OUT.map((step) => way.map(([x, z]): GroundPoint => [x, z - step]));
  const others = [...draft.actors.values()].map(({ track }) => track);
  const room = (route: GroundPoint[]): number => {
    const keys = travel(route, { t0: 0, t1: walk })?.keys ?? [];
    let least: number = ELBOW_ROOM;
    for (const { path, visible } of others)
      for (let t = 0; t < Math.min(LENGTH.fast.pinch, visible[1]); t += 0.1)
        least = Math.min(least, distance(spotAt(path, t), spotAt(keys, t)));
    return least;
  };
  const rooms = ways.map(room);
  return ways[rooms.indexOf(Math.max(...rooms))];
};

/** The hitter due up goes back and someone else walks out with a bat. */
export const pinchHit = (
  draft: ScriptDraft,
  event: SubstitutionEvent,
  { stage, pacing }: { stage: Stage | null; pacing: Shown },
): number => {
  const deck: GroundPoint = [dugoutSpot(event.team)[0] * 0.45, 3];
  // Up from their seat, if the last picture showed them in it.
  const seat = stage?.players.find((p) => p.team === event.team && p.playerId === event.inId)?.at;
  const way = [
    ...(seat ? [seat, ...wayFromSeat(seat, event.team, "relief")] : wayOut(event.team, "relief")),
    deck,
  ];
  const swing = getMotionInfo("bat_loosen").duration + 0.1;
  const all = routeLength(way) / STROLL + 0.7 + swing;
  // Only as much of the way as a stroll with the bat covers, and time for a swing after it.
  const usual = LENGTH[pacing].pinch;
  const moving = pacing === "realistic" ? Math.max(usual, all) : usual;
  const swings = moving > swing + 3;
  const walk = swings ? moving - swing : moving * 0.8;
  // Nobody who never came out from the clubhouse has to go back in.
  const leaving = [...draft.actors.values()].find(
    ({ track }) => track.playerId === event.outId && track.visible[1] > 0,
  );
  // Before a half inning they are still inside, and at Fast it is over before they get that far.
  const inside = leaving && behindRail(leaving.where(0).at, event.team);
  // Or on the way in from the field already, by the other door.
  const goesOn = leaving?.track.role.startsWith("exit_");
  const hurries = leaving && !goesOn && (inside || pacing === "fast");
  if (hurries) headIn(draft, leaving.track.role, { t: 0.3, team: event.team });
  const straight = lastPart(way, (walk - 0.6) * STROLL);
  // At Fast there is no time to wait for each other: they pass on the side of the plate.
  const [start, ...via] = pacing === "fast" ? clearWay(draft, straight, walk) : straight;
  // Both use the same door: the one coming out is through it first, and they pass on the grass.
  const by: GroundPoint = [Math.sign(deck[0]) * PASSING[0], PASSING[1]];
  const waits = behindRail(start, event.team) && pacing === "realistic";
  const wait = waits ? waitInside(draft, [start, ...via], { walk, by }) : 0;
  const seconds = wait + moving;
  const hitter = draft.add({
    role: "relief",
    team: event.team,
    playerId: event.inId,
    at: start,
    yaw: yawToward(start, via[0]),
    side: battingSide(event.after, event.inId),
    throws: "R",
    equipment: { glove: "none", ...helmetOf(event.after, event.inId), batUntil: Infinity },
    idle: "bat_walk",
  });
  // Nobody stands in the door while somebody comes in by it: they are farther back, out of sight.
  if (wait && !seat) hitter.track.visible = [wait, hitter.track.visible[1]];
  hitter.go({ t0: wait, t1: wait + walk, via, gait: "bat_walk", then: "bat_rest" });
  if (swings) hitter.play("bat_loosen", wait + walk, "bat_rest");
  const until =
    wait + (routeLength([start, ...via.slice(0, -1)]) * walk) / routeLength([start, ...via]);
  if (leaving && !goesOn && !hurries) {
    const [door] = wayIn(event.team, "batter");
    const { at } = leaving.where(0);
    const t = Math.max(0.3, until + AHEAD - routeLength([at, by, door]) / WALK_OFF);
    headIn(draft, leaving.track.role, { t, team: event.team, by });
  }
  if (pacing !== "fast") {
    const gone = leaving && !inside && !goesOn ? leaving.track.visible[1] : 0;
    letThrough(draft, event.team, { by, out: until, gone });
  }
  draft.shot({ t: 0, kind: "dugout", subject: "relief" });
  draft.shot({ t: seconds * 0.4, kind: "batter_close", subject: "relief" });
  draft.revealAt = Math.min(1.2, seconds * 0.2);
  return seconds;
};

/** How long the way out may take, metres a second along it, and seconds to look at the change. */
const JOG_OUT: Record<Shown, { longest: number; speed: number; after: number }> = {
  realistic: { longest: 10, speed: 4.6, after: 1.4 },
  brisk: { longest: 4.6, speed: 4.8, after: 0.7 },
  fast: { longest: 2.6, speed: 4.4, after: 1 },
};
const between = (from: GroundPoint, to: GroundPoint, share: number): GroundPoint => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
];

/** The point at which to step round someone standing on the way, if anyone is. */
const stepRound = (from: GroundPoint, to: GroundPoint, standing: GroundPoint): GroundPoint[] => {
  const metres = distance(from, to);
  if (metres < ELBOW_ROOM) return [];
  const [dx, dz] = [(to[0] - from[0]) / metres, (to[1] - from[1]) / metres];
  const [x, z] = [standing[0] - from[0], standing[1] - from[1]];
  const aside = x * dz - z * dx;
  const ahead = x * dx + z * dz;
  if (ahead < 0 || ahead > metres || Math.abs(aside) >= ELBOW_ROOM) return [];
  const step = aside > 0 ? -ELBOW_ROOM : ELBOW_ROOM;
  return [[standing[0] + dz * step, standing[1] - dx * step]];
};

/** Someone jogs out of the dugout and takes over a base; whoever held it jogs off. */
export const pinchRun = (
  draft: ScriptDraft,
  event: PinchRunnerEvent,
  { stage, pacing }: { stage: Stage | null; pacing: Shown },
): number => {
  const { team, base, inId } = event;
  const { longest, speed, after } = JOG_OUT[pacing];
  const old = draft.get(`runner_${(base + 1) as 1 | 2 | 3}`);
  const held = old.where(0).at;
  // Whoever still has a foot on the bag keeps it until the new runner is there.
  const bag = besideBag(base);
  const lead = leadOff(base).at;
  const beside = between(bag, lead, 0.6);
  let spot = bag;
  if (distance(held, bag) < ELBOW_ROOM + 0.3)
    spot = distance(held, beside) < ELBOW_ROOM ? lead : beside;
  // Up from their seat, if the last picture showed them in it.
  const seat = stage?.players.find((p) => p.team === team && p.playerId === inId)?.at;
  const out = wayHome(spot, team, "relief").reverse();
  // Put on base for extra innings, and still on the way in from the field with the others.
  const unseen = old.track.visible[1] <= 0;
  const passing = unseen ? [] : stepRound(out[out.length - 1], spot, held);
  const all = [...(seat ? [seat, ...out.slice(2)] : out), ...passing, spot];
  const way = pacing === "realistic" ? all : lastPart(all, longest * speed);
  const [start, ...via] = way;
  const arrive = routeLength(way) / speed;
  const runner = draft.add({
    role: "relief",
    team,
    playerId: inId,
    at: start,
    yaw: yawToward(start, via[0]),
    side: "R",
    throws: "R",
    equipment: { glove: "none", ...helmetOf(event.after, inId) },
    idle: "stand",
  });
  runner.go({ t0: 0, t1: arrive, via, yaw: yawToward(spot, [0, -14]) });
  if (unseen) {
    // They keep going.
  } else if (behindRail(held, team) || distance(held, dugoutSpot(team)) < ELBOW_ROOM) {
    // Put on second for extra innings straight from the dugout: nobody ever saw them go out.
    old.hide(0);
  } else {
    const home = wayHome(held, team, old.track.role);
    const off = [...stepRound(held, home[0], spot), ...home];
    const t1 = arrive + 0.2 + routeLength([held, ...off]) / 3.6;
    old.face(arrive * 0.4, off[0]);
    old.go({ t0: arrive + 0.2, t1, via: off });
    old.hide(t1);
  }
  const seen = pacing !== "fast" && way.length === all.length;
  if (seen) draft.shot({ t: 0, kind: "dugout", subject: "relief" });
  draft.shot({ t: seen ? arrive * 0.4 : 0, kind: "runner", subject: "relief" });
  const seconds = arrive + after;
  draft.revealAt = Math.min(1.2, seconds * 0.2);
  return seconds;
};

/** Infielders trade spots; the camera pulls back to show it. */
export const shiftDefense = (draft: ScriptDraft, event: ShiftEvent, pacing: Shown): number => {
  const seconds = LENGTH[pacing].shift;
  for (const position of ["1B", "2B", "3B", "SS", "LF", "CF", "RF"] as const) {
    const to = fieldSpot(position, event.after);
    const actor = draft.get(position);
    const metres = distance(actor.where(0).at, to);
    if (metres < 0.5 || metres > 25) continue;
    actor.go({
      t0: 0.2,
      t1: Math.min(seconds, 0.8 + metres / 3),
      via: [to],
      yaw: yawToward(to, [0, 0]),
    });
  }
  draft.shot({ t: 0, kind: "overview", subject: null });
  draft.revealAt = 0.4;
  return seconds;
};
