import { PITCH_CONTACT } from "./battery";
import { clamp01, distanceXZ, headingTo, HOME, interpolate } from "./field";
import type { Assignment } from "./fielding";
import { pose } from "./pose";
import { pursuit } from "./pursuit";
import { landingPoint, selectedFielder } from "./spray";
import type { AnimatedPlayer, BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

type Fielders = Map<string, AnimatedPlayer>;

/** A ball clearing the wall stays loose. The nearest outfielder may
 * reach up at the track, but never gets possession or a glove cue. */
function fenceChase(play: BroadcastPlay, p: number) {
  const player = selectedFielder(play);
  if (!player) return;
  const ball = landingPoint(play);
  const wall = interpolate(ball, HOME, 1.7 / distanceXZ(HOME, ball));
  const gap = distanceXZ(player.position, wall);
  // Project the chase onto the warning track. The ball's clearance
  // above the fence belongs to the flight, never to the running path.
  const destination = moveToward(player, wall, 31);
  const facing = headingTo(player.position, wall);
  const run = pursuit(play, { player, destination, p, arrive: 0.67, facing });
  if (gap <= 31 && ball[1] <= 5 && p >= 0.645 && p <= 0.685) {
    const rise = p < 0.67 ? (p - 0.645) / 0.025 : (0.685 - p) / 0.015;
    run.motion = "jump";
    run.motionProgress = p < 0.67 ? rise * 0.5 : 1 - rise * 0.5;
    const [x, , z] = run.position;
    run.hands = {
      glove: [x + 0.26 * Math.sin(facing), 1.12 + 1.02 * rise, z + 0.26 * Math.cos(facing)],
    };
  }
  if (p > 0.685) run.motion = "idle";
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

/** Move teammates independently. Support routes never enter the possession
 * chain or imply additional outs, throws, missed catches or errors. */
export function supportDefense(play: BroadcastPlay, { fielders, ball, p, collector }: Support) {
  const live = p >= PITCH_CONTACT;
  const drive = live && play.kind === "home-run";
  const chase = drive ? fenceChase(play, p) : undefined;
  if (chase) {
    chase.defense = { role: "pursuit" };
    fielders.set(chase.id, chase);
  }
  const destination = chase ? landingPoint(play) : collector?.pocket;
  const deep = destination && distanceXZ(HOME, destination) > 54;
  const cutoff = destination && destination[0] > 0 ? "SS" : "2B";
  for (const player of play.before.players) {
    const actor = fielders.get(player.id);
    if (actor?.defense) {
      actor.defense.track = ball;
      if (actor.defense.role === "pursuit" && play.kind === "flyout" && play.contact !== "line")
        actor.defense.signal = clamp01((p - 0.46) / 0.065) * clamp01((0.61 - p) / 0.05);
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
    const relay = !!collector?.run && deep && !play.walkOff && player.slot === cutoff;
    const backup = deep && outfield;
    // Stay on the outfield side of the corner infielders even on a
    // shallow single. The cutoff lines up with the plate.
    const target = relay
      ? interpolate(HOME, destination, Math.max(0.49, 33 / destination[2]))
      : destination;
    const distance = distanceXZ(player.position, target);
    const meters = relay
      ? 18
      : backup
        ? Math.min(play.kind === "flyout" && play.contact === "line" ? 13 : 21.5, distance * 0.72)
        : Math.min(distance * 0.26, outfield ? 5 : 1.6 + (player.number % 4) * 0.41);
    const goal = moveToward(player, target, meters);
    const arrive = relay || backup ? (collector?.catchAt ?? 0.67) : deep ? 0.66 : 0.63;
    const playerPose = pursuit(play, {
      player,
      destination: goal,
      p,
      arrive,
      facing: headingTo(goal, destination),
    });
    if (p >= arrive) playerPose.motion = "idle";
    playerPose.defense = {
      role: relay ? "cutoff" : "backup",
      track: ball,
      signal: relay ? clamp01((p - arrive + 0.06) / 0.06) * clamp01((1 - p) / 0.04) : undefined,
    };
    fielders.set(player.id, playerPose);
  }
}
