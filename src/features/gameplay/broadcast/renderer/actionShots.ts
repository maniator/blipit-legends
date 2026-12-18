import type { AnimatedPlayer, Vec3 } from "@feat/gameplay/broadcast/model";

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Set the lens for the width of the play, preserving field context at
 * the plate while keeping deep fly balls large enough to track. */
export function follow(position: Vec3, target: Vec3, span: number): CameraPose {
  const radius = distance(position, target);
  const fov = (360 / Math.PI) * Math.atan(span / (2 * radius));
  return { position, target, fov: Math.max(6, Math.min(52, fov)) };
}

export function popupShot(ball: Vec3, players: AnimatedPlayer[]): CameraPose {
  // A high home-plate view puts grass behind the ball. Frame the existing
  // receiver on the move and tighten on the glove as the ball drops.
  const eye: Vec3 = [0, 36, -24];
  const receiver = players.find(
    (p) =>
      (p.role === "fielder" || p.role === "pitcher") &&
      (p.motion === "run" || p.motion === "catch"),
  );
  if (!receiver) return follow(eye, ball, 15);
  const [rx, ry, rz] = receiver.position;
  const chest: Vec3 = [rx, ry + 1, rz];
  const near = distance(eye, ball);
  const far = distance(eye, chest);
  // Bisect the two sightlines. Only their separation across the lens
  // needs framing, not the distance the ball has left to travel in depth.
  const [x, y, z] = ball;
  const t = near / (near + far);
  const target: Vec3 = [x + t * (rx - x), y + t * (chest[1] - y), z + t * (rz - z)];
  const span = Math.sqrt(Math.max(0, distance(ball, chest) ** 2 - (far - near) ** 2));
  return follow(eye, target, Math.max(6.8, y * 0.85, 3 + 1.35 * span));
}

export function foulShot([x, y, z]: Vec3, ruling: boolean): CameraPose {
  // Look across the plate from the opposite side, never down from directly
  // above the landing point. Return to the umpire while the ball settles.
  const side = x < 0 ? 1 : -1;
  if (ruling) {
    const angle: Vec3 = Math.abs(x) > 8 ? [side * 19, 4.6, 15.5] : [side * 10.5, 5.6, 22];
    return follow(angle, [0, 1.16, -1.25], 5.2);
  }
  return follow([side * 14, 13, 18], [x, Math.max(0.95, y), z], 10);
}
