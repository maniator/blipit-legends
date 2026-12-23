import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import { batColorOf } from "@blipit/scene3d/renderer/characters/identity";
import { BAT_PROFILE } from "@blipit/scene3d/renderer/characters/turnedBat";
import { movesByItself } from "@blipit/scene3d/renderer/finish/moving";
import { bottomHand, handPoint, sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { SavedPlayerLooks } from "@feat/broadcast/timeline/physique";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Scene } from "three";
import { LatheGeometry, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3 } from "three";

import { personId } from "./rosters";

const UP = new Vector3(0, 1, 0);
const FALL = 0.42;

/** The bat a runner has let go of: it drops, rolls to a stop and stays where it fell. */
export class LooseBat {
  private readonly mesh: Mesh<LatheGeometry, MeshStandardMaterial>;
  private readonly held = new Quaternion();
  private readonly flat = new Quaternion();
  private readonly aim = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly saved: SavedPlayerLooks = {},
  ) {
    const outline = BAT_PROFILE.map(([up, radius]) => new Vector2(radius, up));
    this.mesh = new Mesh(
      new LatheGeometry(outline, 18),
      movesByItself(new MeshStandardMaterial({ roughness: 0.42 })),
    );
    this.mesh.castShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(script: PlayScript, time: number): void {
    const batter = script.actors.find((a) => a.role === "batter");
    const dropped = batter?.equipment.batUntil;
    this.mesh.visible = dropped !== undefined && Number.isFinite(dropped) && time >= dropped;
    if (!batter || dropped === undefined || !this.mesh.visible) return;
    const own = batter.playerId ?? batter.role;
    const team = batter.team ?? 0;
    const { before } = script.event;
    const look = this.saved[before.teams[team]]?.[own];
    this.mesh.material.color.set(look?.batColor ?? batColorOf(personId(before, team, own)));
    const { pose, root } = sampleActor(batter, dropped - 1e-3);
    // It falls from the hand that has the knob end.
    const holding = (bottomHand(batter) === "l") === (batter.throws === "R") ? "glove" : "throwing";
    const from: Vec3 = handPoint(batter, dropped - 1e-3, holding);
    const [x, y, z] = pose.batDir ?? [0, -1, 0];
    const c = Math.cos(root.yaw);
    const s = Math.sin(root.yaw);
    this.aim.set(x * c + z * s, y, z * c - x * s).normalize();
    this.held.setFromUnitVectors(UP, this.aim);
    this.aim.setY(0);
    if (this.aim.lengthSq() < 1e-4) this.aim.set(1, 0, 0);
    this.flat.setFromUnitVectors(UP, this.aim.normalize());
    const fallen = Math.min(1, (time - dropped) / FALL);
    const slid = 1 - (1 - Math.min(1, (time - dropped) / 0.9)) ** 2;
    const floor = groundHeight(from[0], from[2]) + 0.034;
    this.mesh.position.set(
      from[0] + this.aim.x * 0.5 * slid,
      from[1] + (floor - from[1]) * fallen * fallen,
      from[2] + this.aim.z * 0.5 * slid,
    );
    this.mesh.quaternion.slerpQuaternions(this.held, this.flat, fallen);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
