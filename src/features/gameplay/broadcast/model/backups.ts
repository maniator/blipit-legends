import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { PITCH_CONTACT } from "./battery";
import { BASES, clamp01, distanceXZ, headingTo, HOME, interpolate } from "./field";
import type { Assignment } from "./fielding";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import { pose } from "./pose";
import { pursuit } from "./pursuit";
import { landingPoint, selectedFielder } from "./spray";
import { challengeAtWall } from "./trackLeap";
import { wallRadius } from "./turf";
import type { AnimatedPlayer, BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

type Fielders = Map<string, AnimatedPlayer>;

/** A ball clearing the wall stays loose. The nearest outfielder may
 * reach up at the track, but never gets possession or a glove cue. */
function fenceChase(play: BroadcastPlay, p: number) {
  const player = selectedFielder(play);
  if (!player) return;
  const ball = landingPoint(play);
  const wall = interpolate(ball, HOME, 1.1 / distanceXZ(HOME, ball));
  const gap = distanceXZ(player.position, wall);
  // Project the chase onto the warning track. The ball's clearance
  // above the fence belongs to the flight, never to the running path.
  const destination = moveToward(player, wall, 31);
  const facing = headingTo(player.position, wall);
  const run = pursuit(play, { player, destination, p, arrive: 0.67, facing });
  if (gap <= 31 && ball[1] <= 3.8) challengeAtWall(run, p);
  if (p > 0.67 && run.motion !== "jump") run.motion = "idle";
  return run;
}

function moveToward(player: BroadcastPlayer, destination: Vec3, maximum: number): Vec3 {
  const point = interpolate(
    player.position,
    destination,
    maximum / Math.max(1, distanceXZ(player.position, destination)),
  );
  point[1] = 0;
  return point;
}

interface Support {
  fielders: Fielders;
  ball: Vec3;
  p: number;
  collector?: Assignment;
}

/** The closest free outfielder trails the catch. The far side pinches
 * toward the gap instead of racing to the same point. Stay in front
 * of the padding on a deep drive or a ball coming off the wall. */
function safetyLane(play: BroadcastPlay, destination: Vec3, primary?: string) {
  let nearest: string | undefined;
  let distance = Infinity;
  for (const player of play.before.players) {
    if (player.role !== "fielder" || player.position[2] < 50 || player.id === primary) continue;
    const gap = distanceXZ(player.position, destination);
    if (gap < distance) {
      nearest = player.id;
      distance = gap;
    }
  }
  const angle = headingTo(HOME, destination);
  const depth = Math.min(wallRadius(angle) - 1.8, distanceXZ(HOME, destination) + 7);
  const behind: Vec3 = [depth * Math.sin(angle), 0, depth * Math.cos(angle)];
  const line = play.kind === "flyout" && play.contact === "line";
  const maximum = line ? 12.2 : play.kind === "double" || play.kind === "triple" ? 31 : 19.5;
  return (player: BroadcastPlayer) =>
    moveToward(
      player,
      behind,
      Math.min(
        distanceXZ(player.position, behind) * 0.84,
        player.id === nearest ? maximum : maximum * 0.4,
      ),
    );
}

/** The other middle infielder guards second behind the cutoff. Keep
 * feet off the runners' paths. A guard is never a force or tag. */
function guardBase(slot?: string): Vec3 | undefined {
  if (slot === "1B") return [BASES[1][0] + 1.65, 0, BASES[1][2]];
  if (slot === "3B") return [BASES[3][0] - 1.65, 0, BASES[3][2]];
  if (slot === "2B" || slot === "SS") return [slot === "2B" ? -1.5 : 1.5, 0, BASES[2][2] + 1.3];
}

function ready(actor: AnimatedPlayer, p: number) {
  return actor.motion === "run"
    ? (1 - (actor.strideWeight ?? 1)) * clamp01((0.58 - p) / 0.08)
    : undefined;
}

/** Move teammates independently. Support routes never enter the possession
 * chain or imply additional outs, throws, missed catches or errors. */
export function supportDefense(play: BroadcastPlay, { fielders, ball, p, collector }: Support) {
  const live = p >= PITCH_CONTACT;
  const drive = live && play.kind === "home-run";
  const chase = drive ? fenceChase(play, p) : undefined;
  if (chase) {
    chase.defense = { role: "pursuit", wall: chase.motion === "jump" };
    fielders.set(chase.id, chase);
  }
  const destination = chase ? landingPoint(play) : collector?.pocket;
  const deep = destination && distanceXZ(HOME, destination) > 54;
  const cutoff = destination && destination[0] > 0 ? "SS" : "2B";
  const safety = deep && safetyLane(play, destination, chase?.id ?? collector?.player.id);
  for (const player of play.before.players) {
    const actor = fielders.get(player.id);
    if (actor?.defense) {
      if (player.role === "fielder") actor.defense.ready ??= ready(actor, p);
      actor.defense.track ??= ball;
      if (actor.defense.role === "pursuit" && play.kind === "flyout" && play.contact !== "line")
        actor.defense.signal = clamp01((p - 0.467) / 0.058) * clamp01((0.59 - p) / 0.058);
      continue;
    }
    if (player.role !== "fielder") continue;
    if (!destination || collector?.tag || (play.bunt && player.position[2] > 50)) {
      const read = pose(player);
      read.defense = {
        role: "read",
        ready: clamp01((p - 0.08 - (player.number % 7) * 0.01) / 0.18) * clamp01((0.5 - p) / 0.14),
        track: ball,
      };
      fielders.set(player.id, read);
      continue;
    }
    const outfield = player.position[2] > 50;
    const lineUp = deep && player.slot === cutoff;
    const relay = !!collector?.run && lineUp && !play.walkOff;
    const guard = deep && !lineUp ? guardBase(player.slot) : undefined;
    let goal: Vec3;
    let arrive = 0.63;
    if (guard) {
      goal = guard;
      arrive = 0.76;
      if (player.slot === "1B" || player.slot === "3B") {
        // A deep drive can keep the bases live for 20 seconds. Finish
        // the short cover inside the diamond before the hitter rounds
        // the bag. Use the same read for a catch, hit or home run.
        const pace = BROADCAST_REALISTIC_PACE_MS;
        const contact = broadcastElapsedAtProgress(pace, play, PITCH_CONTACT);
        const cover = 360 + distanceXZ(player.position, guard) * 325;
        arrive = Math.min(arrive, broadcastProgressAtElapsed(pace, play, contact + cover));
      }
    } else if (safety && outfield) {
      goal = safety(player);
      arrive = collector?.catchAt ?? 0.67;
    } else if (lineUp) {
      // Stay beyond the corner infielders, in line with the plate.
      const target = interpolate(HOME, destination, Math.max(0.49, 33 / destination[2]));
      goal = moveToward(player, target, 18);
      arrive = relay ? collector.catchAt : 0.76;
    } else if (outfield && play.contact === "ground") {
      // On an infield play the wings back up the corners and the
      // center fielder backs the middle of the diamond.
      const base = player.slot === "LF" ? 3 : player.slot === "RF" ? 1 : 2;
      goal = moveToward(player, BASES[base], base === play.forceBase ? 8 : 5);
      arrive = 0.75;
    } else {
      const meters = Math.min(
        distanceXZ(player.position, destination) * 0.26,
        outfield ? 5 : 1.6 + (player.number % 4) * 0.41,
      );
      goal = moveToward(player, destination, meters);
    }
    const playerPose = pursuit(play, {
      player,
      destination: goal,
      p,
      arrive,
      facing: headingTo(goal, destination),
    });
    if (p >= arrive) playerPose.motion = "idle";
    playerPose.defense = {
      role: relay ? "cutoff" : guard ? "cover" : "backup",
      ready: ready(playerPose, p),
      track: ball,
      signal: relay ? clamp01((p - arrive + 0.06) / 0.06) * clamp01((1 - p) / 0.04) : undefined,
    };
    fielders.set(player.id, playerPose);
  }
}
