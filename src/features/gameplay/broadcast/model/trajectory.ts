import { arc as flight, CONTACT, PITCH_CONTACT, sampleBattery } from "./battery";
import { assignments } from "./coverage";
import { clamp01, interpolate } from "./field";
import { type Assignment, fieldPlayer, releasePoint } from "./fielding";
import { flyoutTiming } from "./postContact";
import { hitsBackstop, isBatted, landingPoint } from "./spray";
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

function battedFlight(play: BroadcastPlay, p: number, collector?: Assignment): Vec3 {
  const landing = play.kind === "flyout" && collector ? collector.pocket : landingPoint(play);
  const t = clamp01((p - PITCH_CONTACT) / (0.67 - PITCH_CONTACT));
  if (p >= 0.67 && collector && collector.catchAt > 0.67) {
    // Keep the final hop moving forward. A confirmed hit must touch turf
    // before a defender can take possession.
    const u = (p - 0.67) / (collector.catchAt - 0.67);
    return arc(landing, collector.pocket, u, play.contact === "ground" ? 0.074 : 0.35);
  }
  if (play.contact === "ground" && play.kind !== "foul") {
    const position = interpolate(CONTACT, landing, t);
    const bounces = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 0.52;
    position[1] = 0.045 + (CONTACT[1] - 0.045) * Math.max(0, 1 - 3 * t) + bounces;
    return position;
  }
  if (play.kind === "flyout") return arc(CONTACT, landing, t, flyoutTiming(play.contact).rise);
  const apex =
    play.kind === "home-run" ? 27 : play.contact === "deep" ? 18 : play.contact === "line" ? 4 : 13;
  if (hitsBackstop(play)) {
    if (p < 0.67) return arc(CONTACT, landing, t, 1.75);
    return arc(landing, [landing[0] * 0.95, 0.08, -16.1], (p - 0.67) / 0.205, 1.05);
  }
  if (play.kind === "foul") return p < 0.67 ? arc(CONTACT, landing, t, 3.15) : foulSkip(landing, p);

  return arc(CONTACT, landing, t, apex);
}

/** Sample the ball and all active fielders together. A relay starts only
 * after the previous receiver has closed the mitt, gathered and thrown. */
export function defensiveFrame(play: BroadcastPlay, p: number, pitchBall: Vec3) {
  const fielders = new Map<string, AnimatedPlayer>();
  let ball = pitchBall;
  if (p < PITCH_CONTACT) return { fielders, ball };
  const defenders = assignments(play);
  const collector = defenders[0];
  if (isBatted(play) && (!collector || p < collector.catchAt))
    ball = battedFlight(play, p, collector);
  for (const a of defenders) {
    const actor = fieldPlayer(a, p, play);
    fielders.set(a.player.id, actor);
    const { hands } = actor;
    if (hands?.holding) ball = hands[hands.holding]!;
    else if (a.releaseAt && p > a.releaseAt) {
      const target = defenders.find((other) => other.base && other.catchAt > a.catchAt);
      if (target && p < target.catchAt)
        ball = arc(
          releasePoint(a),
          target.pocket,
          (p - a.releaseAt) / (target.catchAt - a.releaseAt),
          a.base ? 0.9 : 1.1,
        );
    }
  }
  return { fielders, ball };
}

export function sampleBall(play: BroadcastPlay, progress: number): Vec3 {
  const p = clamp01(progress);
  return defensiveFrame(play, p, sampleBattery(play, p).ball).ball;
}
