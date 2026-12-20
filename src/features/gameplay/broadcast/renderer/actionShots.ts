import type { AnimatedPlayer, Vec3 } from "@feat/gameplay/broadcast/model";
import { clamp01, interpolate } from "@feat/gameplay/broadcast/model/field";

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Set the lens for the width of the play, preserving field context at
 * the plate while keeping deep fly balls large enough to track. */
export function follow(position: Vec3, target: Vec3, span: number, minFov = 6): CameraPose {
  const radius = distance(position, target);
  const fov = (360 / Math.PI) * Math.atan(span / (2 * radius));
  return { position, target, fov: Math.max(minFov, Math.min(52, fov)) };
}

/** Follow the visible ball until a fielder closes on it. Open the lens to
 * include the running lane, then tighten on the glove and planted foot.
 * The same frame drives a hit, a catch and an unsuccessful reach. */
export function pursuitShot(ball: Vec3, players: AnimatedPlayer[], outfield: boolean) {
  return fieldAngle(ball, players, { outfield, replay: false });
}

function returnShot(ball: Vec3, player: AnimatedPlayer, players: AnimatedPlayer[], side: number) {
  // Look across the pickup from the line. Keep the lead foot and throwing
  // shoulder visible until the ball has travelled beyond the follow-through.
  const [x, , z] = player.position;
  const batter = players.find(
    (p) => p.role === "batter" && (p.motion === "run" || p.motion === "slide"),
  );
  const away =
    player.motion === "throw" && !player.hands?.holding && distance(player.position, ball) > 6.5;
  const wide = away && batter;
  const eye: Vec3 = wide
    ? [x < 0 ? 47 : -47, 14, 20]
    : [side * (player.slot === "CF" ? 31 : 64), 7, 51];
  const focus: Vec3 = wide ? [batter.position[0], 1, batter.position[2]] : [x, 1, z];
  const near = distance(eye, ball);
  const far = distance(eye, focus);
  const target = interpolate(ball, focus, near / (near + far));
  target[1] = Math.max(1.05, target[1]);
  const span = Math.sqrt(Math.max(0, distance(ball, focus) ** 2 - (near - far) ** 2));
  return follow(eye, target, Math.max(4.35, 3.4 + 1.5 * span), 2);
}

/** Follow the visible throw past the releasing hand, then close on the
 * receiving player. The ball itself is the focus at mid-flight. This
 * also works on a single seek with no previous frame or wall clock. */
function relayFocus(ball: Vec3, origin: Vec3, to: Vec3, from: AnimatedPlayer) {
  const [x, y, z] = from.position;
  const chest: Vec3 = [x, y + 1, z];
  const away = distance(ball, chest);
  const incoming = distance(ball, to);
  const balance = (incoming - away) / Math.max(0.001, incoming + away);
  return interpolate(origin, balance > 0 ? chest : to, balance * balance);
}

/** A lower reverse angle for an automatic replay. Stay with the hand
 * through the exchange, then follow the throw to the receiving glove. */
export function fieldAngle(
  ball: Vec3,
  players: AnimatedPlayer[],
  { outfield, replay }: { outfield: boolean; replay: boolean },
) {
  const pursuit = players.find((player) => player.defense?.role === "pursuit");
  // A high home-side camera keeps the grass under both the ball and the
  // runner on a deep flight. Face across the route in the corner fields.
  const side = pursuit?.slot === "RF" ? -1 : 1;
  if (
    replay &&
    outfield &&
    pursuit &&
    (pursuit.motion === "field" || pursuit.motion === "throw") &&
    players.some((a) => a.defense?.role === "cutoff")
  )
    return returnShot(ball, pursuit, players, side);
  // A liner can carry the right-side infielders into shallow right.
  // Reverse from across the diamond to keep the web clear of the cap.
  // The defensive slot stays fixed through the turn and the catch.
  const reverseSide = pursuit?.slot === "2B" || pursuit?.slot === "1B" ? 1 : -side;
  const eye: Vec3 = replay
    ? outfield
      ? [reverseSide * 46, 15, 19]
      : [25.8, 6.8, 13]
    : outfield
      ? [side * 30, 31, -16]
      : [-30, 22, 1];
  const [x, y, z] = ball;
  const start: Vec3 = [x, Math.max(outfield ? 1.1 : 0.88, outfield ? y * 0.84 : y), z];
  const width = outfield ? Math.max(14, y * 0.85) : 15;
  const holder = players.find((player) => player.defense && player.hands?.holding);
  const cover =
    !outfield && pursuit?.motion === "throw" && !holder
      ? players.find((player) => player.defense?.force?.relay)
      : undefined;
  const receiver =
    holder ??
    (cover?.motion !== "throw" ? cover : undefined) ??
    (pursuit?.motion === "throw"
      ? players
          .filter(
            (player) =>
              (player.defense?.role === "cover" || player.defense?.role === "cutoff") &&
              player.motion !== "throw",
          )
          .sort((a, b) => distance(a.position, ball) - distance(b.position, ball))[0]
      : pursuit);
  if (!receiver) return follow(eye, start, width);
  const [rx, ry, rz] = receiver.position;
  const focus: Vec3 = [rx, ry + 1, rz];
  const chest =
    !outfield && !holder && pursuit?.motion === "throw"
      ? relayFocus(ball, start, focus, cover?.motion === "throw" ? cover : pursuit)
      : focus;
  const gap = distance(ball, chest);
  // Bring the playing surface into frame as the ball crosses the
  // infield. Waiting until it descends misses most of the pursuit.
  const flight =
    outfield && receiver === pursuit && pursuit.motion !== "throw"
      ? clamp01((Math.hypot(x, z) - 16) / 24)
      : 0;
  const mix = Math.max(flight, clamp01((34 - gap) / 18));
  const weight = mix * mix * (3 - 2 * mix);
  const near = distance(eye, ball),
    far = distance(eye, chest);
  const middle = interpolate(ball, chest, near / (near + far));
  const target = interpolate(start, middle, weight);
  target[1] = Math.max(1.05, target[1]);
  const span = Math.sqrt(Math.max(0, gap ** 2 - (far - near) ** 2));
  // As a high drive passes the infield, trade unused space above and
  // below the two sightlines for a clearer look at the pursuit.
  const high = flight * clamp01((y - 5) / 9) * clamp01((Math.hypot(x, z) - 35) / 16);
  const field = replay
    ? Math.max(4.35, 3.25 + 1.48 * span)
    : Math.max(7, 5 + (1.43 - 0.35 * high) * span);
  const visible = width + (field - width) * weight;
  return follow(eye, target, visible, replay ? 2 : outfield ? 3.6 : 6);
}

export function popupShot(ball: Vec3, players: AnimatedPlayer[]): CameraPose {
  // A high home-plate view puts grass behind the ball. Frame the existing
  // receiver on the move and tighten on the glove as the ball drops.
  const eye: Vec3 = [0, 36, -24];
  const receiver =
    players.find((p) => p.defense?.role === "pursuit") ??
    players.find(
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
