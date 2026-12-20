import { initialBall } from "./battery";
import { screenLane } from "./bullpen";
import { clamp01, distanceXZ, HOME, MOUND } from "./field";
import { setInBox } from "./plateExchange";
import { pose } from "./pose";
import {
  benchMark,
  bullpen,
  dugout,
  equipmentBay,
  releaseBat,
  sidelinePose,
  teamSide,
  travel,
  waiting,
} from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  BroadcastPlayer,
  FieldTransitionCue,
  Vec3,
} from "./types";

const matches = (a: BroadcastPlayer, b: BroadcastPlayer) => a.id === b.id && a.team === b.team;

function entrance(player: BroadcastPlayer): Vec3 {
  if (player.role === "pitcher") return bullpen(player.team);
  if (player.slot === "in-hole") return equipmentBay(player.team);
  return dugout(player.team, farGate(player));
}

function farGate(player: BroadcastPlayer) {
  // The straight run from the far gate to the corner outfield cuts
  // through the bullpen. The same applies to the outside passing lane
  // of a shifted middle infielder. Leave via the plate end in both cases.
  if (player.role === "fielder" && screenLane(dugout(player.team, true), player.position) > -1.2)
    return false;
  // The plate-side gate avoids traffic around the corner coach on
  // journeys across the diamond, including the runner at second.
  return (
    (player.role === "fielder" || player.role === "runner") &&
    player.position[0] * teamSide(player.team) > 0
  );
}

/** Select a pair of passing lanes around the stationary fielders and
 * base coaches. Reversing the route automatically uses the other lane. */
function passingLane(from: Vec3, to: Vec3, occupied: BroadcastPlayer[], gateDirection = 0) {
  const side = gateDirection * Math.sign(gateDirection > 0 ? from[0] : to[0]);
  const limit =
    gateDirection > 0 ? screenLane(from, to) : gateDirection < 0 ? screenLane(to, from) : -Infinity;
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const length = Math.hypot(dx, dz);
  // A shifted middle infielder can have the corner coach, an occupied
  // bag and the corner infielder across both lanes. Allow a wider turn
  // around that cluster on short trips, keeping long outfield routes intact.
  const maximum = Math.max(1.15, length * 0.18, Math.min(6, length * 0.26));
  let best = 0.8,
    bestGap = 0;
  for (let width = 0.8; width < maximum; width += 0.4) {
    // Keep the lanes apart when the screen forces both players infield.
    const center = limit + width > 0 ? side * (limit + width + (width - 0.8)) : 0;
    const lane = center + width;
    let gap = Infinity;
    for (const { position } of occupied) {
      const x = position[0] - from[0],
        z = position[2] - from[2];
      const t = (x * dx + z * dz) / (length * length);
      if (t <= 0 || t >= 1) continue;
      const weight = Math.sin(t * Math.PI);
      const offset = (z * dx - x * dz) / length - center * weight;
      gap = Math.min(gap, Math.abs(Math.abs(offset) - width * weight));
    }
    if (gap > 0.94) return lane;
    if (gap > bestGap) {
      bestGap = gap;
      best = lane;
    }
  }
  return best;
}

/** A brief shoulder roll at the bullpen screen, jog across the grass,
 * walk up the slope and a dry load. No ball or simulated delivery. */
function reliefEntrance(player: BroadcastPlayer, p: number) {
  const gate = bullpen(player.team);
  if (p < 0.09) {
    const lift = Math.sin((Math.PI * p) / 0.09);
    const across = player.handedness === "L" ? 1 : -1;
    return pose(player, {
      position: gate,
      facing: MOUND,
      hands: {
        throwing: [gate[0] + 0.21 * across, 0.96 + lift * 0.93, gate[2] + 0.32 * across],
      },
    });
  }
  if (p >= 0.82)
    return pose(player, {
      facing: HOME,
      motion: "stretch",
      motionProgress: 0.31 * Math.sin((Math.PI * (p - 0.82)) / 0.18),
    });
  const jog = p < 0.46;
  const t = jog ? ((p - 0.09) * 0.68) / 0.37 : 0.68 + ((p - 0.46) * 0.32) / 0.36;
  return travel(
    player,
    gate,
    player.position,
    t,
    jog ? "run" : "walk",
    -2.3 * teamSide(player.team),
  );
}

/** Both players exist during the exchange. An absent lineup slot never
 * promotes a bench edit into a pitching or baserunning event. */
export function sampleSubstitution(play: BroadcastPlay, p: number): BroadcastFrame {
  const previous = [...play.before.players, ...(play.before.sideline ?? [])];
  const next = [...play.after.players, ...(play.after.sideline ?? [])];
  const change = play.kind === "substitution";
  const occupied = change
    ? next.filter((player) =>
        previous.some(
          (old) => matches(old, player) && distanceXZ(player.position, old.position) < 0.1,
        ),
      )
    : [];
  const arriving = next.find((player) => !previous.some((old) => matches(old, player)));
  const role =
    play.substitutionRole ??
    (arriving?.role === "pitcher"
      ? "pitcher"
      : arriving?.role === "runner"
        ? "runner"
        : arriving?.role === "batter"
          ? "batter"
          : "defense");
  const leaving = change && p < 0.4;
  const transition: FieldTransitionCue = {
    kind: change ? "substitution" : "shift",
    phase: leaving ? "leaving" : "entering",
    progress: change ? (leaving ? p / 0.4 : (p - 0.4) / 0.6) : p,
    substitution: change ? role : undefined,
  };
  const players: AnimatedPlayer[] = next.map((player) => {
    const old = previous.find((prior) => matches(prior, player));
    const from = old?.position ?? entrance(player);
    const distance = distanceXZ(from, player.position);
    if (role === "pitcher" && change && player.role === "catcher" && p >= 0.82)
      return pose(player, { motion: "receive", motionProgress: (p - 0.82) / 0.18, facing: MOUND });
    if (distance < 0.1) return player.role === "coach" ? sidelinePose(player, p) : waiting(player);
    const motion = distance > 18 && player.role !== "pitcher" ? "run" : "walk";
    // A change of batting side moves the umpire a short step across
    // the back of the box. An arcing passing lane would cross the catcher.
    const lane =
      change && player.role !== "umpire" && player.slot !== "in-hole"
        ? passingLane(from, player.position, occupied, !old && player.role === "fielder" ? 1 : 0)
        : 0;
    const carry = player.role === "batter" || player.role === "on-deck";
    const actor =
      change && !old && player.role === "pitcher"
        ? reliefEntrance(player, p)
        : !old && player.role === "batter"
          ? p < 0.76
            ? travel(player, from, player.position, p / 0.76, motion, lane, true, {
                start: 0.08,
                stop: 0.13,
                toHeading: 0,
              })
            : setInBox(player, (p - 0.76) / 0.23)
          : travel(player, from, player.position, p, motion, lane, carry, {
              start: 0.13,
              stop: 0.13,
              fromHeading: old?.heading,
              toHeading: waiting(player).heading,
            });
    if (!leaving && change && (!old || player.id === play.substitution?.playerInId))
      transition.focus = actor.position;
    return actor;
  });
  if (change) {
    for (const player of previous) {
      if (next.some((current) => matches(current, player))) continue;
      // The reserve is already inside the dugout. Pass behind the rail
      // coach to the near bay as the replacement comes from the far end.
      const reserve = player.slot === "in-hole";
      const exit = reserve
        ? benchMark(player.team, { along: 13.86, outside: 9.68 })
        : dugout(player.team, farGate(player));
      const motion =
        player.role === "pitcher" || distanceXZ(player.position, exit) < 18 ? "walk" : "run";
      const lane = reserve
        ? 0.28 * teamSide(player.team)
        : passingLane(player.position, exit, occupied, player.role === "fielder" ? -1 : 0);
      const carry = player.role === "batter" || player.role === "on-deck";
      const walk = travel(
        player,
        player.position,
        exit,
        carry ? (p - 0.09) / 0.91 : clamp01(p),
        motion,
        lane,
        carry,
        { start: 0.09, fromHeading: carry ? undefined : waiting(player).heading },
      );
      const actor =
        carry && p < 0.09 ? releaseBat(player, waiting(player), walk.heading, p / 0.09) : walk;
      if (leaving) transition.focus = actor.position;
      players.push(actor);
    }
    transition.focus ??= play.substitution ? dugout(play.substitution.team) : HOME;
  }
  return { players, ball: initialBall(play.after.players), phase: "reset", transition };
}
