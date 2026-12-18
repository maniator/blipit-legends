import type { BroadcastFrame, BroadcastPlay, Vec3 } from "@feat/gameplay/broadcast/model";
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
  kind?: BroadcastPlay["kind"];
  reducedMotion: boolean;
}

export function chooseShot(mode: CameraMode, { phase, kind, reducedMotion }: ShotContext): Shot {
  if (mode !== "automatic") return mode;
  if (reducedMotion) return "wide";
  if (kind === "shift" || kind === "substitution") return "wide";
  if (phase === "pitch" || phase === "reset") return "pitching";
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
      return "home";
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

function trackedTarget(ball: Vec3, height: number, maxZ: number): Vec3 {
  // Keep key field context in view, even when a high fly ball reaches the stands.
  return [
    Math.max(-42, Math.min(42, ball[0])),
    Math.max(height, ball[1]),
    Math.min(maxZ, Math.max(7, ball[2])),
  ];
}

export function shotPose(shot: Shot, ball: Vec3): CameraPose {
  if (shot === "outfield") {
    return { position: [50, 25, 18], target: trackedTarget(ball, 1.5, 117), fov: 52 };
  }
  if (shot === "infield") {
    return { position: [-30, 22, 1], target: trackedTarget(ball, 1, 50), fov: 54 };
  }
  if (shot === "runner") {
    return { position: [39, 13, 16], target: trackedTarget(ball, 1, 48), fov: 52 };
  }
  return fixed[shot] ?? fixed.pitching!;
}
