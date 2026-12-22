import type { Vec3 } from "@feat/broadcast/field/geometry";
import { BALL_RADIUS } from "@feat/broadcast/field/geometry";
import { groundHeight } from "@feat/broadcast/field/ground";
import { sampleBall } from "@feat/broadcast/timeline/sampling";
import type { BallSegment, PlayScript } from "@feat/broadcast/timeline/types";
import type { PerspectiveCamera, Scene } from "three";
import { Mesh, MeshStandardMaterial, SphereGeometry } from "three";

import { movesByItself } from "../finish/moving";
import { outOfSight } from "./comingDown";

/** Smallest share of the picture's height the ball may shrink to, so a phone can follow it. */
const MIN_SCREEN = 0.0052;
const MAX_GROWTH = 7;

/** Metres from a hand, a glove or the bat within which the ball has its true size, and full growth. */
const TRUE_SIZE = 0.4;
const FULL_GROWTH = 4;
/** A flight that ends higher than this above the ground did not end on the ground. */
const BOUNCE = 0.1;

const metresBetween = (a: Vec3, b: Vec3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Where one stretch of the ball's way meets the next, if somebody or a bat is there. */
const touchedAt = (
  before: BallSegment | undefined,
  after: BallSegment | undefined,
): Vec3 | null => {
  if (before?.kind === "flight" && after?.kind === "held") return before.to;
  if (after?.kind === "flight" && before?.kind === "held") return after.from;
  if (before?.kind !== "flight" || after?.kind !== "flight") return null;
  const [x, y, z] = after.from;
  return y - groundHeight(x, z) > BOUNCE ? after.from : null;
};

/** 0 where the ball has to fit a hand, a glove or the bat, 1 where it is on its own. */
export const freedomOf = ({ ball }: PlayScript, t: number, at: Vec3): number => {
  let now = 0;
  while (now < ball.length - 1 && ball[now + 1].t0 <= t) now++;
  if (!ball[now] || ball[now].kind === "held") return 0;
  const ends = [touchedAt(ball[now - 1], ball[now]), touchedAt(ball[now], ball[now + 1])];
  const metres = Math.min(...ends.map((end) => (end ? metresBetween(end, at) : Infinity)));
  const k = Math.min(1, Math.max(0, (metres - TRUE_SIZE) / (FULL_GROWTH - TRUE_SIZE)));
  return k * k * (3 - 2 * k);
};

export class BallView {
  private readonly mesh: Mesh<SphereGeometry, MeshStandardMaterial>;

  constructor(private readonly scene: Scene) {
    const material = new MeshStandardMaterial({
      color: "#ffffff",
      emissive: "#ffffff",
      emissiveIntensity: 0.25,
      roughness: 0.6,
    });
    this.mesh = new Mesh(new SphereGeometry(BALL_RADIUS, 20, 14), movesByItself(material));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
  }

  update(script: PlayScript, time: number, camera: PerspectiveCamera): void {
    const at = outOfSight(script, time) ? null : sampleBall(script, time);
    this.mesh.visible = at !== null;
    if (!at) return;
    const [x, y, z] = at;
    this.mesh.position.set(x, y, z);
    const metres = camera.position.distanceTo(this.mesh.position);
    const pictureHeight = 2 * metres * Math.tan((camera.fov * Math.PI) / 360);
    const wanted = (MIN_SCREEN * pictureHeight) / (2 * BALL_RADIUS);
    const grown = Math.min(MAX_GROWTH, Math.max(1, wanted)) - 1;
    const size = 1 + grown * freedomOf(script, time, at);
    this.mesh.scale.setScalar(size);
    // However large it is drawn, it lies on the ground and not in it.
    this.mesh.position.y = Math.max(BALL_RADIUS * size + groundHeight(x, z), y);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
