import type { Vec3 } from "@feat/broadcast/field/geometry";
import { BALL_RADIUS } from "@feat/broadcast/field/geometry";
import { groundHeight } from "@feat/broadcast/field/ground";
import type { PerspectiveCamera, Scene } from "three";
import { Mesh, MeshStandardMaterial, SphereGeometry } from "three";

import { movesByItself } from "../finish/moving";

/** Smallest share of the picture's height the ball may shrink to, so a phone can follow it. */
const MIN_SCREEN = 0.0052;
const MAX_GROWTH = 7;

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

  update(at: Vec3 | null, inHand: boolean, camera: PerspectiveCamera): void {
    this.mesh.visible = at !== null;
    if (!at) return;
    this.mesh.position.set(at[0], Math.max(BALL_RADIUS + groundHeight(at[0], at[2]), at[1]), at[2]);
    const metres = camera.position.distanceTo(this.mesh.position);
    const pictureHeight = 2 * metres * Math.tan((camera.fov * Math.PI) / 360);
    const wanted = (MIN_SCREEN * pictureHeight) / (2 * BALL_RADIUS);
    this.mesh.scale.setScalar(inHand ? 1 : Math.min(MAX_GROWTH, Math.max(1, wanted)));
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
