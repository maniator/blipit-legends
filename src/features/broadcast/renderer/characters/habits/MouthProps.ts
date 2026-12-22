import type { FaceCue, MouthAct } from "@feat/broadcast/renderer/types";
import {
  type Bone,
  type Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";

import { movesByItself } from "../../finish/moving";
import { trait } from "../identity";
import { bubbleSize } from "./mouth";

/** The gum bubble, and what gets spat out. Built the first time someone needs it. */

const FORWARD = new Vector3(0, 0, 1);
const GRAVITY = -9.8;
/** Radius in metres of a full bubble, smallest and largest. */
const BUBBLE = [0.021, 0.036] as const;
const GUM = ["#e88fa8", "#e27f9c", "#efa3b5"];
/** Seconds a popped bubble hangs on the lips before it is pulled in. */
const TATTERS = 0.32;

interface Bit {
  /** Metres per second, along the mouth, up and sideways. */
  speed: readonly [ahead: number, up: number, side: number];
  size: readonly [x: number, y: number, z: number];
}
const spray = (id: string, count: number, make: (k: number, i: number) => Bit): Bit[] =>
  Array.from({ length: count }, (_, i) => make(trait(id, `bit:${i}`), i));
const spitOf = (id: string): Bit[] =>
  spray(id, 6, (k, i) => ({
    speed: [2.7 - i * 0.13, 0.3 - i * 0.04, (k - 0.5) * 0.22],
    size: [0.0021 - i * 0.0002, 0.0021 - i * 0.0002, 0.013 - i * 0.0015],
  }));
const shellOf = (id: string): Bit[] =>
  spray(id, 2, (k, i) => ({
    speed: [1.7 + k * 0.4, 0.5 - i * 0.15, (k - 0.5) * 0.5],
    size: [0.0032, 0.0014, 0.0058],
  }));

export class MouthProps {
  private readonly ball = new SphereGeometry(1, 20, 14);
  private readonly gum: Mesh<SphereGeometry, MeshStandardMaterial>;
  private readonly bits: Mesh<SphereGeometry, MeshStandardMaterial>[] = [];
  private readonly wet = movesByItself(
    new MeshStandardMaterial({ color: "#e9eef0", roughness: 0.12 }),
  );
  private readonly shell = movesByItself(
    new MeshStandardMaterial({ color: "#5d554b", roughness: 0.8 }),
  );
  private readonly from = new Vector3();
  private readonly ahead = new Vector3();
  private readonly side = new Vector3();
  private readonly velocity = new Vector3();
  private readonly toBody = new Matrix4();
  private readonly turn = new Quaternion();
  /** Which act the spray left the mouth in, so that it keeps flying where it was sent. */
  private launched: number | null = null;
  private last = 0;

  constructor(
    private readonly id: string,
    private readonly body: Group,
    private readonly head: Bone,
    /** Between the lips, from the head joint. */
    private readonly lips: Vector3,
  ) {
    const color = GUM[Math.floor(trait(id, "flavour") * GUM.length)];
    this.gum = new Mesh(
      this.ball,
      movesByItself(new MeshStandardMaterial({ color, roughness: 0.28 })),
    );
    this.gum.visible = false;
    this.gum.castShadow = true;
    head.add(this.gum);
  }

  hide(): void {
    this.gum.visible = false;
    for (const bit of this.bits) bit.visible = false;
  }

  update({ habit, time, mood }: FaceCue): void {
    this.hide();
    const act = habit?.act;
    if (act?.kind !== "spit" && act?.kind !== "shell") this.launched = null;
    if (!act || mood === "shouting") return;
    if (act.kind === "bubble") this.blow(act);
    else if ((act.kind === "spit" || act.kind === "shell") && act.at >= 0) this.spit(act, time);
  }

  private blow(act: MouthAct): void {
    const full = BUBBLE[0] + (BUBBLE[1] - BUBBLE[0]) * trait(this.id, `lungs:${act.seconds}`);
    const { gum, lips } = this;
    const since = act.at - act.seconds;
    if (since >= TATTERS) return;
    if (since >= 0) {
      // Popped: what is left clings to the lips and is drawn in.
      const left = 1 - since / TATTERS;
      gum.visible = true;
      gum.scale.set(full * 0.62 * left, full * 0.5 * left, 0.0022);
      gum.position.copy(lips).addScaledVector(FORWARD, 0.003 * left);
      return;
    }
    const radius = full * bubbleSize(act);
    if (radius < 0.003) return;
    gum.visible = true;
    // Never quite round, and it trembles with the breath behind it.
    const breath = 1 + 0.025 * Math.sin(act.at * 9);
    gum.scale.set(radius, radius * 0.96, radius * breath);
    gum.position.copy(lips).addScaledVector(FORWARD, radius * 0.86 - 0.002);
    gum.position.y -= radius * 0.12;
  }

  private spit(act: MouthAct, time: number): void {
    const start = time - act.at;
    const rewound = act.at < this.last;
    this.last = act.at;
    if (this.launched === null || rewound || Math.abs(this.launched - start) > 0.05) {
      this.launched = start;
      this.head.updateWorldMatrix(true, false);
      this.toBody.copy(this.body.matrixWorld).invert().multiply(this.head.matrixWorld);
      this.from.copy(this.lips).applyMatrix4(this.toBody);
      this.ahead.set(0, 0, 1).transformDirection(this.toBody);
      this.side.set(1, 0, 0).transformDirection(this.toBody);
    }
    const shells = act.kind === "shell";
    (shells ? shellOf(this.id) : spitOf(this.id)).forEach(({ speed, size }, i) => {
      const bit = this.bit(i);
      // They leave one after another, not as a cloud.
      const t = act.at - i * (shells ? 0.03 : 0.007);
      if (t < 0) return;
      this.velocity.copy(this.ahead).multiplyScalar(speed[0]).addScaledVector(this.side, speed[2]);
      this.velocity.y += speed[1];
      bit.position.copy(this.from).addScaledVector(this.velocity, t);
      bit.position.y += (GRAVITY * t * t) / 2;
      if (bit.position.y < 0.005) return;
      this.velocity.y += GRAVITY * t;
      bit.quaternion.copy(this.turn.setFromUnitVectors(FORWARD, this.velocity.normalize()));
      if (shells) bit.rotateX(t * 25 + i * 2);
      bit.scale.set(size[0], size[1], size[2]);
      bit.material = shells ? this.shell : this.wet;
      bit.visible = true;
    });
  }

  private bit(i: number): Mesh<SphereGeometry, MeshStandardMaterial> {
    let bit = this.bits[i];
    if (!bit) {
      bit = new Mesh(this.ball, this.wet);
      bit.visible = false;
      this.body.add(bit);
      this.bits[i] = bit;
    }
    return bit;
  }

  dispose(): void {
    this.gum.removeFromParent();
    this.bits.forEach((bit) => bit.removeFromParent());
    this.ball.dispose();
    this.gum.material.dispose();
    this.wet.dispose();
    this.shell.dispose();
  }
}
