import type { BufferGeometry, MeshStandardMaterial, PerspectiveCamera, Scene } from "three";
import { Mesh } from "three";

import type { Vec3 } from "../../field/geometry";
import { BALL_RADIUS } from "../../field/geometry";
import { groundHeight } from "../../field/ground";
import type { BallTurn } from "../../timeline/ballTurn";
import type { BallSegment } from "../../timeline/types";
import { movesByItself } from "../finish/moving";
import type { Smear } from "./baseball";
import { baseballMaterial, baseballShape } from "./baseball";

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
export const freedomOf = ({ ball }: Pick<BallMoment, "ball">, t: number, at: Vec3): number => {
  let now = 0;
  while (now < ball.length - 1 && ball[now + 1].t0 <= t) now++;
  if (!ball[now] || ball[now].kind === "held") return 0;
  const ends = [touchedAt(ball[now - 1], ball[now]), touchedAt(ball[now], ball[now + 1])];
  const metres = Math.min(...ends.map((end) => (end ? metresBetween(end, at) : Infinity)));
  const k = Math.min(1, Math.max(0, (metres - TRUE_SIZE) / (FULL_GROWTH - TRUE_SIZE)));
  return k * k * (3 - 2 * k);
};

/** Light of its own: enough to follow a speck across the grass, hardly any up close. */
const GLOW = { near: 0.08, far: 0.25 };
/** Seconds a television camera's shutter is open for one picture of play at full speed. */
const SHUTTER = 1 / 2000;

interface BallMoment {
  ball: readonly BallSegment[];
  time: number;
  /** How it is turned. Asked only while somebody could see it: a hand takes time to work out. */
  turned?: () => BallTurn;
  /** Seconds of play in each second of the viewer's. */
  rate?: number;
}

export class BallView {
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(private readonly scene: Scene) {
    this.mesh = new Mesh(baseballShape(), movesByItself(baseballMaterial()));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
  }

  update(
    at: Vec3 | null,
    { ball, time, turned, rate = 1 }: BallMoment,
    camera: PerspectiveCamera,
  ): void {
    this.mesh.visible = at !== null;
    if (!at) return;
    const [x, y, z] = at;
    this.mesh.position.set(x, y, z);
    const metres = camera.position.distanceTo(this.mesh.position);
    const pictureHeight = 2 * metres * Math.tan((camera.fov * Math.PI) / 360);
    const wanted = (MIN_SCREEN * pictureHeight) / (2 * BALL_RADIUS);
    const grown = Math.min(MAX_GROWTH, Math.max(1, wanted)) - 1;
    const size = 1 + grown * freedomOf({ ball }, time, at);
    this.mesh.scale.setScalar(size);
    // However large it is drawn, it lies on the ground and not in it.
    this.mesh.position.y = Math.max(BALL_RADIUS * size + groundHeight(x, z), y);
    const { material } = this.mesh;
    const far = Math.min(1, Math.max(0, wanted / 2));
    material.emissiveIntensity = GLOW.near + (GLOW.far - GLOW.near) * far;
    // From so far away that it is drawn larger than it is, its seams are a hint of pink.
    const seen = wanted < 1 ? turned?.() : undefined;
    if (seen) this.mesh.quaternion.set(...seen.turn);
    const smear = (material.userData.smear as Smear).value;
    smear.set(...(seen?.axis ?? [0, 0, 0])).multiplyScalar((seen?.spin ?? 0) * rate * SHUTTER);
    smear.applyQuaternion(this.mesh.quaternion.clone().conjugate());
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
