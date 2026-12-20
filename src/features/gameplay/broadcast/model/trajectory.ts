import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { FLIGHT_END, GATHER_SHARE, GLOVE_CLOSE } from "./actionClock";
import { supportDefense } from "./backups";
import { arc as flight, PITCH_CONTACT, sampleBattery } from "./battery";
import { catchLeap } from "./catchLeap";
import { assignments } from "./coverage";
import { stance } from "./defensiveStance";
import { clamp01, distanceXZ, headingTo, interpolate } from "./field";
import { type Assignment, fieldPlayer, releasePoint } from "./fielding";
import { easeBetween } from "./pitchMotion";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import { flyoutTiming } from "./postContact";
import { originOf } from "./pursuit";
import { hitsBackstop, isBatted, landingPoint, sampleHash } from "./spray";
import { groundHeight, sampleRoll } from "./turf";
import type { AnimatedPlayer, BroadcastPlay, Vec3 } from "./types";

export { PITCH_CONTACT, RELEASE, RETURN_CATCH, returnsToPitcher } from "./battery";
export { hitsBackstop, isBatted, landingPoint, selectedFielder } from "./spray";

const arc = (from: Vec3, to: Vec3, t: number, height: number) =>
  flight(from, to, { progress: t, height });

function foulSkip(landing: Vec3, p: number): Vec3 {
  // The first bounce and the umpire's signal share the reveal frame.
  // Carry two shorter hops into a slowing roll before the side screen.
  const t = clamp01((p - FLIGHT_END) / 0.31);
  const carry = 1 + 0.42 * t * (2 - t);
  const hop = t < 0.35 ? t / 0.35 : clamp01((t - 0.35) / 0.17);
  const height = 4 * (t < 0.35 ? 0.39 : 0.09) * hop * (1 - hop);
  return [landing[0] * carry, landing[1] + height, landing[2] * carry];
}

/** Air resistance acts on horizontal carry. Keep the time of the apex
 * independent of that drag and let sidespin bend the ball in the air. */
function carry(
  from: Vec3,
  to: Vec3,
  { t, lift, drag, bend }: { t: number; lift: number; drag: number; bend: number },
) {
  const a = t * (1 - t);
  const curve = (4 * bend * a) / Math.max(1, distanceXZ(from, to));
  const position = interpolate(from, to, t + drag * a);
  position[0] += curve * (to[2] - from[2]);
  position[2] -= curve * (to[0] - from[0]);
  position[1] = from[1] + (to[1] - from[1]) * t + 4 * lift * a;
  return position;
}

function launchGain(play: BroadcastPlay, forward: number, drag: number, seconds: number) {
  const launch = play.contact === "pop" ? 14 : play.contact === "fly" ? 22 : 31;
  return Math.min(5, Math.max(0, (launch * seconds) / forward - 1 - drag));
}

/** A grounder loses speed in the dirt. Its average trip speed is too
 * slow at the bat. Use the existing flight time to front-load distance,
 * leaving every hop, catch time, endpoint and vertical arc intact. */
function separate(
  play: BroadcastPlay,
  origin: Vec3,
  end: Vec3,
  position: Vec3,
  t: number,
  drag: number,
) {
  const forward = end[2] - origin[2];
  if (t <= 0 || t >= 1 || forward < 1 || play.bunt || play.sacrificeBunt) return position;
  const time = (p: number) => broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, p);
  const seconds = (time(FLIGHT_END) - time(PITCH_CONTACT)) / 1000;
  // Integrate a decaying velocity. Its contribution starts at gain,
  // decreases to -gain/11 and sums to exactly zero at the endpoint.
  const gain = launchGain(play, forward, drag, seconds);
  const advance = (gain * (1 - (1 - t) ** 12 - t)) / 11;
  position[0] += (end[0] - origin[0]) * advance;
  position[2] += forward * advance;
  return position;
}

const shortHopLift = 0.025;

function battedFlight(play: BroadcastPlay, p: number, contact: Vec3, collector?: Assignment): Vec3 {
  let landing =
    collector?.run?.landing ??
    (play.kind === "flyout" && collector ? collector.pocket : landingPoint(play));
  if (collector && !collector.run && play.contact === "ground") {
    // Keep hard grounders moving through the last hop. Only shorten the
    // gap if the incoming speed can't carry it in the time remaining.
    const { barehand, catchAt, pocket } = collector;
    const time = (phase: number) =>
      broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, phase);
    const trip = time(FLIGHT_END) - time(PITCH_CONTACT);
    const drag = barehand ? 0.38 : 0.18;
    const gain = barehand ? 0 : launchGain(play, landing[2] - contact[2], drag, trip / 1000);
    const speed = (distanceXZ(contact, landing) * (1 - drag - gain / 11)) / trip;
    const range = speed * (time(catchAt) - time(FLIGHT_END));
    // Reserve speed for the vertical component of the outgoing arc.
    const rise = pocket[1] - landing[1] + (barehand ? 0 : 4 * shortHopLift);
    const run = Math.min(range * 0.88, Math.sqrt(Math.max(0, range ** 2 - rise ** 2)));
    const hop = interpolate(pocket, landing, Math.min(1, run / distanceXZ(landing, pocket)));
    landing = [hop[0], landing[1], hop[2]];
  }
  const t = clamp01((p - PITCH_CONTACT) / (FLIGHT_END - PITCH_CONTACT));
  if (p >= FLIGHT_END && collector && collector.catchAt > FLIGHT_END) {
    // Keep the final hop moving forward. A confirmed hit must touch turf
    // before a defender can take possession.
    const u = (p - FLIGHT_END) / (collector.catchAt - FLIGHT_END);
    if (collector.run) {
      const roll =
        play.kind === "triple"
          ? 5.95
          : play.kind === "double"
            ? 4.0
            : play.contact === "ground"
              ? 1.4
              : 1.86;
      return sampleRoll(collector.run, u, roll, play);
    }
    return arc(landing, collector.pocket, u, collector.barehand ? 0 : shortHopLift);
  }
  if (play.contact === "ground" && play.kind !== "foul") {
    const soft = !!(play.bunt || play.sacrificeBunt);
    const position = carry(contact, landing, {
      t,
      lift: 0,
      drag: soft ? 0.38 : 0.18,
      bend: (sampleHash(play, "spin") - 0.5) * 0.41,
    });
    position[1] = groundHeight(t, { from: contact[1], soft });
    return separate(play, contact, landing, position, t, 0.18);
  }
  if (hitsBackstop(play)) {
    if (p < FLIGHT_END) return arc(contact, landing, t, 1.75);
    return arc(landing, [landing[0] * 0.95, 0.08, -16.1], (p - FLIGHT_END) / 0.205, 1.05);
  }
  if (play.kind === "foul")
    return p < FLIGHT_END ? arc(contact, landing, t, 3.15) : foulSkip(landing, p);
  if (play.kind === "home-run" && p > FLIGHT_END) {
    const u = clamp01((p - FLIGHT_END) / (0.003 + 0.001 * landing[1]));
    const reach = 1 + u * landing[1] * 0.008;
    return [landing[0] * reach, landing[1] * (1 - u) + 1.1 * u, landing[2] * reach];
  }
  const lift =
    play.kind === "flyout"
      ? flyoutTiming(play.contact).rise
      : play.kind === "home-run"
        ? 25.4
        : play.kind === "triple"
          ? 9.2
          : play.kind === "double"
            ? 6.9
            : play.contact === "line"
              ? 7.5
              : 10.2;
  const spin = sampleHash(play, "spin") - 0.5;
  const bend = distanceXZ(contact, landing) * Math.sign(spin) * (0.006 + Math.abs(spin) * 0.043);
  return separate(
    play,
    contact,
    landing,
    carry(contact, landing, { t, lift, drag: 0.17, bend }),
    t,
    0.17,
  );
}

function relay(from: Assignment, to: Assignment, t: number) {
  return carry(releasePoint(from), to.pocket, {
    t,
    lift: from.flipSeconds
      ? (9.81 * from.flipSeconds ** 2) / 8
      : to.cutoffAt
        ? 2.92
        : from.base
          ? 0.72
          : to.base === 2
            ? 0.42
            : 1.15,
    drag: 0.035,
    bend: from.flipSeconds ? 0 : from.player.handedness === "L" ? -0.12 : 0.12,
  });
}

/** Carry the throwing hand along the actual release vector. The game
 * clock can change slope exactly here. Work in elapsed time on each
 * side of that marker, with a shorter deceleration after separation. */
function followThrow(play: BroadcastPlay, p: number, from: Assignment, to: Assignment, hand: Vec3) {
  const at = from.releaseAt!;
  const clock = (t: number) => broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, t);
  const start = clock(at);
  const elapsed = clock(p) - start;
  const before = elapsed < 0;
  const mix = easeBetween(Math.abs(elapsed), 0, before ? 85 : 34);
  if (mix === 1) return hand;
  // The hand travels only a short distance at launch speed. This clock
  // has unit slope at release and falls back to the arm's slower swing
  // on either side. Mirror the start of the flight for the approach.
  const steady = before ? 0.095 : 0.065;
  const ms = Math.abs(elapsed);
  const time = ms * (steady + (1 - steady) / (1 + ms / (before ? 5.8 : 2)));
  const point = relay(from, to, time / (clock(to.catchAt) - start));
  if (before) {
    const origin = releasePoint(from);
    for (let i = 0; i < 3; i++) point[i] = 2 * origin[i] - point[i];
  }
  return interpolate(point, hand, mix);
}

/** A dive and a tag have very different play clocks. The pocket opens
 * during the last quarter second and folds in as the ball is secured. */
function reachWeight(play: BroadcastPlay, p: number, a: Assignment) {
  const clock = (at: number) => broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, at);
  const elapsed = clock(p) - clock(a.catchAt);
  // Release the receiving pose before the wrist rolls down over the bag.
  const close = a.tag ? easeBetween(elapsed, 10, 142) : easeBetween(elapsed, 45, 195);
  return easeBetween(elapsed, -240, -25) * (1 - close);
}

/** Sample the ball and all active fielders together. A relay starts only
 * after the previous receiver has closed the mitt, gathered and thrown. */
export function defensiveFrame(play: BroadcastPlay, p: number, pitchBall: Vec3) {
  const fielders = new Map<string, AnimatedPlayer>();
  let ball = pitchBall;
  if (p < PITCH_CONTACT) {
    supportDefense(play, { fielders, ball, p });
    return { fielders, ball };
  }
  const defenders = assignments(play);
  const collector = defenders[0];
  if (isBatted(play) && (!collector || p < collector.catchAt))
    ball = battedFlight(play, p, pitchBall, collector);
  for (const [i, a] of defenders.entries()) {
    const actor = fieldPlayer(a, p, play);
    const { hands } = actor;
    const reaching = a.motion === "dive" || a.motion === "slide" || !!a.tag;
    if (hands && (reaching || a.motion === "catch" || a.motion === "jump")) {
      // Use the final tangent of the same flight used to draw the ball.
      // Hold through closure, then let the wrist relax into the transfer.
      const after = p - a.catchAt;
      const gather = a.releaseAt ? (a.releaseAt - a.catchAt) * GATHER_SHARE : 0.082;
      const weight = reaching
        ? reachWeight(play, p, a)
        : easeBetween(after, -0.048, -0.007) * (1 - easeBetween(after, GLOVE_CLOSE, gather));
      if (weight > 0) {
        const prior = a.tag
          ? sampleBattery(play, a.catchAt - 0.002).ball
          : i
            ? relay(defenders[i - 1], a, 0.98)
            : battedFlight(play, a.catchAt - 0.002, pitchBall, a);
        const [x, y, z] = a.pocket;
        const { facing } = stance(a);
        const c = Math.cos(facing),
          s = Math.sin(facing);
        const dx = prior[0] - x,
          dz = prior[2] - z;
        hands.receive = { direction: [c * dx - s * dz, prior[1] - y, s * dx + c * dz], weight };
        if (reaching) hands.receive.style = a.tag ? "tag" : "reach";
      }
    }
    if (play.kind === "flyout" && (a.motion === "catch" || a.motion === "jump") && actor.defense) {
      // When the ball reaches the cap, its bearing changes too rapidly
      // to follow. Carry the last clear sightline into the receiving hand.
      const course = headingTo(originOf(a.player), stance(a).plant);
      const shoulder = Math.sin(a.player.heading - course) < 0 ? -1 : 1;
      const clock = (phase: number) =>
        broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, phase);
      const take = clock(a.catchAt);
      const elapsed = clock(p) - take;
      if (actor.motion === "jump" && actor.defense.steps) {
        catchLeap(play, { actor, a, take, elapsed });
      }
      const receive = clamp01((elapsed + 165) / 475);
      const approach =
        receive > 0 && receive < 1
          ? battedFlight(
              play,
              broadcastProgressAtElapsed(BROADCAST_REALISTIC_PACE_MS, play, take - 165),
              pitchBall,
              a,
            )
          : undefined;
      actor.defense.flight = { shoulder, receive, approach };
    }
    const target = defenders[i + 1];
    // Avoid sampling the clock outside the release window.
    if (hands?.throwing && target && a.releaseAt && Math.abs(p - a.releaseAt) < 0.02)
      hands.throwing = followThrow(play, p, a, target, hands.throwing);
    fielders.set(a.player.id, actor);
    if (hands?.holding) ball = hands[hands.holding]!;
    else if (a.releaseAt && p > a.releaseAt) {
      if (hands && a.flipSeconds && target) {
        // Follow the ball out of the hand for 55 ms, then let the
        // fingers settle into a loose bend as the arm comes down.
        const seconds = (a.flipSeconds * (p - a.releaseAt)) / (target.catchAt - a.releaseAt);
        hands.flipOpen =
          easeBetween(seconds, 0, 0.055) * (1 - 0.45 * easeBetween(actor.motionProgress, 0.7, 1));
      }
      if (target && p < target.catchAt)
        ball = relay(a, target, (p - a.releaseAt) / (target.catchAt - a.releaseAt));
    }
  }
  supportDefense(play, { fielders, ball, p, collector });
  return { fielders, ball, collector };
}

export function sampleBall(play: BroadcastPlay, progress: number): Vec3 {
  const p = clamp01(progress);
  return defensiveFrame(play, p, sampleBattery(play, p).ball).ball;
}
