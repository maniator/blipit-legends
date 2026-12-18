import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  Vec3,
} from "@feat/gameplay/broadcast/model";
import type { CameraMode } from "@feat/gameplay/broadcast/ui/preferences";

export type { CameraMode } from "@feat/gameplay/broadcast/ui/preferences";

type Shot = Exclude<CameraMode, "automatic">;
interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

interface ShotContext {
  phase: BroadcastFrame["phase"];
  frame?: BroadcastFrame;
  kind?: BroadcastPlay["kind"];
  reducedMotion: boolean;
}

/** When two runners tag up, follow the lead runner through the plate. */
function advancingRunner(players: AnimatedPlayer[]) {
  return players.reduce<AnimatedPlayer | undefined>((lead, player) => {
    if (player.role !== "runner" || (player.motion !== "run" && player.motion !== "walk"))
      return lead;
    return (player.base ?? 0) > (lead?.base ?? 0) ? player : lead;
  }, undefined);
}

export function chooseShot(
  mode: CameraMode,
  { phase, kind, reducedMotion, frame }: ShotContext,
): Shot {
  if (mode !== "automatic") return mode;
  if (reducedMotion) return "wide";
  if (kind === "shift" || kind === "substitution") return "wide";
  if (kind === "walk" && frame?.players.some((p) => p.role === "batter" && p.motion === "run"))
    return "runner";
  if (phase === "pitch" || phase === "reset") return "pitching";
  if (frame) {
    // Keep the actual point of contact on the centre-field shot. Use
    // sampled positions so replay seeking selects the same camera.
    const [x, y, z] = frame.ball;
    if (phase === "contact" && Math.abs(z) < 2 && Math.abs(x) < 1.6 && y < 1.65) return "pitching";
    if (kind === "home-run" && z > 50 && y <= 4.05) return "runner";
    if (
      kind === "flyout" &&
      frame.players.some((p) => p.hands?.holding && p.motionProgress >= 0.6) &&
      advancingRunner(frame.players)
    )
      return "runner";
    if (
      (kind === "single" || kind === "double" || kind === "triple") &&
      frame.players.some((p) => p.hands?.holding)
    )
      return "runner";
  }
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
      return "infield";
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

/** Set the lens for the width of the play, preserving field context at
 * the plate while keeping deep fly balls large enough to track. */
function follow(position: Vec3, target: Vec3, span: number): CameraPose {
  const radius = Math.hypot(
    position[0] - target[0],
    position[1] - target[1],
    position[2] - target[2],
  );
  const fov = (360 / Math.PI) * Math.atan(span / (2 * radius));
  return { position, target, fov: Math.max(6, Math.min(52, fov)) };
}
export function shotPose(
  shot: Shot,
  ball: Vec3,
  players: BroadcastFrame["players"] = [],
  kind?: BroadcastPlay["kind"],
): CameraPose {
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
  const [x, y, z] = ball;
  if (shot === "outfield")
    return follow([50, 25, 18], [x, Math.max(1.1, y * 0.84), z], Math.max(14, y * 0.85));
  if (shot === "infield") return follow([-30, 22, 1], [x, Math.max(0.88, y), z], 15);
  if (shot === "runner") {
    const followBatter =
      kind !== "flyout" &&
      (batter?.motion === "run" || batter?.motion === "walk" || batter?.motion === "celebrate");
    const runner =
      players.find((p) => p.motion === "slide") ??
      (followBatter
        ? batter
        : (advancingRunner(players) ?? players.find((p) => p.role === "runner")));
    const [rx, , rz] = runner?.position ?? ball;
    return follow(
      [39, 13, 16],
      [rx, runner?.motion === "slide" ? 0.62 : 1, rz],
      runner?.motion === "slide" ? 5 : 8,
    );
  }
  return fixed[shot] ?? fixed.pitching!;
}
