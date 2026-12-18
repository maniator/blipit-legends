import { supportDefense } from "./backups";
import { arc as flight, PITCH_CONTACT, sampleBattery } from "./battery";
import { assignments } from "./coverage";
import { clamp01, distanceXZ, interpolate } from "./field";
import { type Assignment, fieldPlayer, releasePoint } from "./fielding";
import { flyoutTiming } from "./postContact";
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
  const t = clamp01((p - 0.67) / 0.31);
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

function battedFlight(play: BroadcastPlay, p: number, contact: Vec3, collector?: Assignment): Vec3 {
  const landing =
    collector?.run?.landing ??
    (play.kind === "flyout" && collector ? collector.pocket : landingPoint(play));
  const t = clamp01((p - PITCH_CONTACT) / (0.67 - PITCH_CONTACT));
  if (p >= 0.67 && collector && collector.catchAt > 0.67) {
    // Keep the final hop moving forward. A confirmed hit must touch turf
    // before a defender can take possession.
    const u = (p - 0.67) / (collector.catchAt - 0.67);
    if (collector.run) {
      const roll =
        play.kind === "triple"
          ? 5.95
          : play.kind === "double"
            ? 4.0
            : play.contact === "ground"
              ? 1.4
              : 1.86;
      return sampleRoll(collector.run, u, roll, play.contact === "ground");
    }
    return arc(landing, collector.pocket, u, collector.barehand ? 0.01 : 0.04);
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
    return position;
  }
  if (hitsBackstop(play)) {
    if (p < 0.67) return arc(contact, landing, t, 1.75);
    return arc(landing, [landing[0] * 0.95, 0.08, -16.1], (p - 0.67) / 0.205, 1.05);
  }
  if (play.kind === "foul") return p < 0.67 ? arc(contact, landing, t, 3.15) : foulSkip(landing, p);
  if (play.kind === "home-run" && p > 0.67) {
    const u = clamp01((p - 0.67) / (0.003 + 0.001 * landing[1]));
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
  return carry(contact, landing, { t, lift, drag: 0.17, bend });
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
  for (const a of defenders) {
    const actor = fieldPlayer(a, p, play);
    fielders.set(a.player.id, actor);
    const { hands } = actor;
    if (hands?.holding) ball = hands[hands.holding]!;
    else if (a.releaseAt && p > a.releaseAt) {
      const target = defenders.find((other) => other.catchAt > a.catchAt);
      if (target && p < target.catchAt)
        ball = carry(releasePoint(a), target.pocket, {
          t: (p - a.releaseAt) / (target.catchAt - a.releaseAt),
          lift: target.cutoffAt ? 2.92 : a.base ? 0.72 : target.base === 2 ? 0.42 : 1.15,
          drag: 0.035,
          bend: a.player.handedness === "L" ? -0.12 : 0.12,
        });
    }
  }
  supportDefense(play, { fielders, ball, p, collector });
  return { fielders, ball };
}

export function sampleBall(play: BroadcastPlay, progress: number): Vec3 {
  const p = clamp01(progress);
  return defensiveFrame(play, p, sampleBattery(play, p).ball).ball;
}
