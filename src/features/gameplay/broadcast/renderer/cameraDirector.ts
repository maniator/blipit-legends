import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  FieldTransitionCue,
  Vec3,
} from "@feat/gameplay/broadcast/model";
import type { CameraMode } from "@feat/gameplay/broadcast/ui/preferences";

import { isAttempt } from "../model/actionClock";
import { wallRadius } from "../model/turf";
import { type CameraPose, follow, foulShot, popupShot, pursuitShot } from "./actionShots";
import { attemptShot } from "./attemptShot";

export type { CameraMode } from "@feat/gameplay/broadcast/ui/preferences";

type Shot = Exclude<CameraMode, "automatic"> | "presentation" | "popup" | "foul" | "ruling";

interface ShotContext {
  phase: BroadcastFrame["phase"];
  frame?: BroadcastFrame;
  kind?: BroadcastPlay["kind"];
  contact?: BroadcastPlay["contact"];
  aspect?: number;
  thirdOut?: boolean;
  reducedMotion: boolean;
}

export const framingScale = (aspect: number) => Math.max(1, Math.min(2, 0.92 / aspect));

/** Keep the first part of the follow-through only while the live ball
 * fits in the center-field lens. Its optical axis shifts with the box. */
function atPlate(frame: BroadcastFrame, aspect: number) {
  const [x, y, z] = frame.ball;
  if (Math.abs(z) >= 6 || y >= 2.95) return false;
  const view = fixed.pitching!;
  const side = frame.players.find((p) => p.role === "batter")?.handedness === "L" ? -1 : 1;
  const depth = view.position[2] - z;
  const center =
    (side * view.position[0] * (z - view.target[2])) / (view.position[2] - view.target[2]);
  const halfWidth = depth * Math.tan((Math.PI * view.fov * framingScale(aspect)) / 360) * aspect;
  return Math.abs(x - center) < 0.86 * halfWidth;
}

/** When two runners tag up, follow the lead runner through the plate. */
function advancingRunner(players: AnimatedPlayer[]) {
  return players.reduce<AnimatedPlayer | undefined>((lead, player) => {
    if (player.role !== "runner" || (player.motion !== "run" && player.motion !== "walk"))
      return lead;
    return (player.base ?? 0) > (lead?.base ?? 0) ? player : lead;
  }, undefined);
}

/** A lead runner can reach home well before a ball in the gap is picked
 * up. Let the visible approach trigger the live cut, even without a throw. */
function atHome(player: AnimatedPlayer) {
  return player.runningHome && Math.hypot(player.position[0], player.position[2]) <= 6.5;
}

export function chooseShot(
  mode: CameraMode,
  { phase, kind, contact, reducedMotion, frame, thirdOut, aspect = 16 / 9 }: ShotContext,
): Shot {
  // Cover roster edits in every view, including manual orbit. Both the
  // change of sides and the cut from the full field to the winning six
  // need a new framing for the first frame of the smaller group.
  const cue = frame?.transition;
  if (
    (cue?.kind === "changeover" && (cue.phase === "stretch" || cue.phase === "entertainment")) ||
    (cue?.kind === "postgame" && cue.phase === "handshake")
  )
    return "presentation";
  if (mode !== "automatic") return mode;
  if (reducedMotion) return "wide";
  if (frame?.transition) return "presentation";
  if (isAttempt(kind) && frame?.players.some((p) => p.attempt)) return "runner";
  if (kind === "shift" || kind === "substitution") return "wide";
  if (kind === "walk" && frame?.players.some((p) => p.role === "batter" && p.motion === "run"))
    return "runner";
  if (phase === "pitch" || phase === "reset") return "pitching";
  if (frame) {
    // Let the hitter turn through contact while the ball is still inside
    // the center-field lens. Cut sooner on a rising or sharply pulled ball.
    const [x, , z] = frame.ball;
    if (phase === "contact" && atPlate(frame, aspect)) return "pitching";
    if (
      kind === "home-run" &&
      z > 50 &&
      Math.hypot(x, z) > wallRadius(Math.atan2(x, z)) + 0.45 &&
      !frame.players.some((p) => p.defense?.role === "pursuit" && p.motion === "jump")
    )
      return "runner";
    // A tag-up starts on the catch. Show the glove closing, then cut
    // on the runner's first step. Stay with the runner through a transfer.
    if (
      kind === "flyout" &&
      !thirdOut &&
      frame.players.some(
        (p) =>
          p.defense?.role === "pursuit" &&
          (p.motion === "throw" ||
            p.hands?.holding === "throwing" ||
            (p.hands?.holding === "glove" && (p.hands.squeeze ?? 0) >= 0.25)),
      ) &&
      advancingRunner(frame.players)
    )
      return "runner";
    // Let a single settle into the glove before cutting to first.
    // Prioritize runners heading home and live extra-base relays.
    const showPickup = kind === "single" && !frame.players.some((p) => p.runningHome);
    if (
      (kind === "single" || kind === "double" || kind === "triple") &&
      frame.players.some(
        (p) =>
          atHome(p) ||
          (p.hands?.holding &&
            (!showPickup || p.hands.holding === "throwing" || p.hands.squeeze === 1)) ||
          (p.defense?.role === "pursuit" && p.motion === "throw"),
      )
    )
      return "runner";
  }
  if (kind === "flyout" && contact === "pop") return "popup";
  switch (kind) {
    case "home-run":
    case "double":
    case "triple":
    case "flyout":
      return "outfield";
    case "groundout":
    case "double-play":
    case "fielder-choice":
    case "single":
      return "infield";
    case "steal":
    case "caught-stealing":
      return "runner";
    case "foul":
      // A ball rebounding off the net is still high when the umpire signals.
      return frame &&
        frame.ball[1] < 1.1 &&
        frame.players.some((p) => p.motion === "foul-call" && p.motionProgress >= 0.42)
        ? "ruling"
        : "foul";
    default:
      return "pitching";
  }
}

const fixed: Partial<Record<Shot, CameraPose>> = {
  pitching: { position: [6, 4.1, 62], target: [0, 0.95, 8], fov: 5.8 },
  home: { position: [-0.4, 4, -13], target: [0, 1, 23], fov: 48 },
  pitcher: { position: [2.4, 2.6, 22], target: [0, 1, 0], fov: 37 },
  batter: { position: [-5.6, 1.8, 4.2], target: [0.5, 1.1, 0], fov: 30 },
  "pitcher-close": { position: [5.7, 2.3, 12.8], target: [0, 1.1, 18.44], fov: 22 },
  wide: { position: [1.8, 30, -28], target: [0, 0, 37], fov: 55 },
  overview: { position: [-76, 88, 130], target: [0, 0, 38], fov: 50 },
  free: { position: [40, 24, -15], target: [0, 0, 28], fov: 48 },
};

function presentation(cue: FieldTransitionCue, players: AnimatedPlayer[]): CameraPose {
  const [x, , z] = cue.focus ?? [0, 0, 10];
  const aim: Vec3 = [x, 1.1, z];
  if (cue.kind === "shift") return fixed.wide!;
  if (cue.kind === "substitution") {
    // Look in from the grass, below the dugout roof, when the next
    // reserve changes before it is their turn in the on-deck circle.
    if (cue.substitution === "lineup") return follow([Math.sign(x) * 8, 2.25, 13], aim, 3.2);
    if (cue.substitution === "pitcher") {
      // Establish the reliever at the bullpen screen before covering
      // the departing starter. Keep the mound warmup in a tighter shot.
      if (cue.phase === "leaving" && cue.progress < 0.3) {
        const incoming = players.find((p) => p.role === "pitcher" && Math.abs(p.position[0]) > 20);
        if (incoming) {
          const [rx, , rz] = incoming.position;
          return follow([Math.sign(rx) * 9, 4.6, 13], [rx, 1.1, rz], 6.8);
        }
      }
      if (cue.phase === "entering" && cue.progress >= 0.7)
        return follow([4.6, 2.7, 10.2], aim, 4.1);
    }
    const infield = cue.substitution === "pitcher" || cue.substitution === "batter";
    return follow([0.5, 10, -11], aim, infield ? 8 : 12);
  }
  if (cue.kind === "changeover") {
    if (cue.phase === "stretch" || cue.phase === "entertainment") {
      // The camera sits just behind the protective screen. Rows four
      // through seven fill the lens, including the nearest detailed fans.
      const stretch = cue.phase === "stretch";
      const pan = Math.cos(Math.PI * cue.progress);
      if (stretch) return follow([0, 4.25, -18.35], [2.95 * pan, 4.25, -27.5], 4.25);
      const half = cue.halfIndex ?? 0;
      const side = half % 2 ? 1 : -1;
      switch (Math.floor(half / 2) % 3) {
        case 1:
          return follow([side * 1.6, 3.95, -18.4], [side * 2.4 + 0.72 * pan, 3.85, -26.2], 4.1);
        case 2:
          return follow([side * 6.8, 6.5, -18.25], [side * 12.9 - 0.95 * pan, 6.7, -27.4], 6.9);
        default:
          return follow([side * 5.8, 5.2, -18.25], [side * 10.8 + 0.9 * pan, 4.7, -25.35], 6.2);
      }
    }
    return follow([2.1, 20, -21], [0, 0, 22], 42);
  }
  if (cue.kind === "pregame" && cue.phase === "establishing")
    return { ...fixed.overview!, fov: 54 - cue.progress * 6 };
  if ((cue.kind === "next-batter" || cue.kind === "home-run") && cue.phase === "entering") {
    const deck = players.find((actor) => actor.role === "on-deck");
    if (deck && cue.progress >= 0.23 && cue.progress < 0.68) {
      // Show both the approaching hitter and the next swing in the
      // circle, then cut in for the helmet adjustment and stance.
      const [dx, , dz] = deck.position;
      const center: Vec3 = [(x + dx) / 2, 1.1, (z + dz) / 2];
      return follow([Math.sign(dx) * 7, 6, 23], center, Math.max(8, Math.abs(dx - x) + 2.6));
    }
    // Keep the catcher visible behind either batter's box.
    return cue.progress >= 0.68
      ? follow([x > 0 ? -4.5 : 4.5, 2.15, 7.2], aim, 4.2)
      : follow([4, 6, 24], aim, 7.5);
  }
  if (cue.kind === "postgame") {
    if (cue.phase === "final") return fixed.wide!;
    // Look across both lines so the nearest player does not obscure
    // the teammate opposite or the contact between their hands.
    if (cue.phase === "handshake") return follow([11.5, 5.8, z - 11], aim, 5.8);
    return follow([7.5, 4.7, -8], aim, 8.6);
  }
  return follow([4, 7, 26], aim, cue.phase === "celebration" ? 6.5 : 9);
}

export function shotPose(
  shot: Shot,
  ball: Vec3,
  players: BroadcastFrame["players"] = [],
  kind?: BroadcastPlay["kind"],
  transition?: FieldTransitionCue,
): CameraPose {
  if (shot === "presentation") return transition ? presentation(transition, players) : fixed.wide!;
  const batter = players.find((p) => p.role === "batter");
  const side = batter?.handedness === "L" ? -1 : 1;
  if (shot === "pitching") {
    const view = fixed.pitching!;
    return { ...view, position: [view.position[0] * side, view.position[1], view.position[2]] };
  }
  if (shot === "batter") {
    const view = fixed.batter!;
    return {
      ...view,
      position: [view.position[0] * side, view.position[1], view.position[2]],
      target: [view.target[0] * side, view.target[1], 0],
    };
  }
  if (shot === "popup") return popupShot(ball, players);
  if (shot === "foul" || shot === "ruling") return foulShot(ball, shot === "ruling");
  if (shot === "outfield" || shot === "infield")
    return pursuitShot(ball, players, shot === "outfield");
  if (shot === "runner") {
    const breaker = players.find((player) => player.attempt);
    if (breaker) return attemptShot(breaker, ball, side);
    // Look across the third-base line. Keep one composition as successive
    // runners come through, rather than panning back to a runner already
    // past home. A homer still stays with the ball until it clears the wall.
    if (kind === "single" || kind === "double" || kind === "triple" || kind === "home-run") {
      const scorers = players.filter((player) => player.runningHome);
      const crossing = scorers.some(atHome);
      // Return to the hitter once the last home-run escort has walked
      // clear. A solo shot follows the hitter all the way round.
      if (
        crossing &&
        (kind === "home-run"
          ? scorers.some(
              (p) => p.motion === "run" || Math.hypot(p.position[0], p.position[2]) < 2.4,
            )
          : scorers.length > 1)
      ) {
        // Offset toward the mound so neither dugout's exit lane lines
        // up with the incoming runner in the lens.
        return follow([-7.5, 4.8, 16.2], [0.4, 1.05, 0.4], 8.4);
      }
    }
    // After the outfielder controls the ball, keep the runner rounding
    // third in view until the plate crossing. Let a following runner take
    // over once the first has slowed to a walk beyond the plate.
    const crossing =
      kind === "single" || kind === "double" || kind === "triple"
        ? (advancingRunner(
            players.filter((player) => player.runningHome && player.motion === "run"),
          ) ?? players.find((player) => player.runningHome))
        : undefined;
    const followBatter =
      kind !== "flyout" &&
      (batter?.motion === "run" || batter?.motion === "walk" || batter?.motion === "celebrate");
    const runner =
      players.find((p) => p.motion === "slide" && p.role === "runner") ??
      crossing ??
      (followBatter
        ? batter
        : (advancingRunner(players) ?? players.find((p) => p.role === "runner")));
    const [rx, , rz] = runner?.position ?? ball;
    return follow(
      // The third-base cable is at x=31.27 here. Shoot on the field
      // side of the screen for an unobstructed view of the tag.
      [29.5, 8.3, 16],
      [rx, runner?.motion === "slide" ? 0.62 : 1, rz],
      // Ease the lens in as the runner approaches the camera at third.
      runner?.motion === "slide" ? 5 : Math.max(5.3, 8 - Math.max(0, rx - 10) * 0.3),
    );
  }
  return fixed[shot] ?? fixed.pitching!;
}
