import * as THREE from "three";

import type { CrowdFrame } from "../crowdMotion";
import { type StadiumQuality, visualNoise } from "../materials";
import type { Seat } from "../spectators";
import { type PartySeat, planAttendance, styles } from "./attendance";
import { createFanFabric } from "./fabric";
import type { FanStyle } from "./fan";
import { buildSpectator } from "./person";
import { type FanPoseInput, writeFanPose } from "./pose";

export interface Aisle {
  bottom: THREE.Vector3;
  top: THREE.Vector3;
}
const height = { child: 0.69, teen: 0.91, senior: 0.94, adult: 1 };
const density = { low: 0.49, medium: 0.64, high: 0.78, ultra: 0.86 };
const hz = { low: 12, medium: 20, high: 24, ultra: 30 };

interface Track extends FanPoseInput {
  size: number;
  x: number;
  y: number;
  z: number;
  heading: number;
}
function track(style: FanStyle, person?: PartySeat): Track {
  const seat = person?.seat;
  return {
    style,
    seed: seat?.index ?? style.seed,
    size: seat ? height[style.age] * (0.94 + 0.115 * visualNoise(seat.index, 24)) : 1,
    x: seat?.p.x ?? 0,
    y: seat?.y ?? 0,
    z: seat?.p.z ?? 0,
    heading: seat?.yaw ?? 0,
    time: 0,
    reaction: 0,
    anticipation: 0,
    stretch: 0,
    yaw: 0,
    pitch: 0,
    walking: !person,
    companion: person?.companion ?? 0,
    reducedMotion: false,
  };
}

/** Front sections share skeleton rows and garment textures. Instance matrices
 * are uploaded once per seated viewer. Only visitors in the aisles move roots. */
export function createBoxSeats(group: THREE.Group, seats: Seat[], aisles: Aisle[]) {
  const guests = planAttendance(seats).filter((p) => p.priority < density.ultra);
  const tracks: Track[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const fabric = createFanFabric(styles.length * 4 + aisles.length, guests.length + aisles.length);
  const batches: {
    mesh: THREE.InstancedMesh;
    coarse: THREE.BufferGeometry;
    fine?: THREE.BufferGeometry;
    priorities: number[];
    front: boolean;
  }[] = [];
  const dummy = new THREE.Object3D();
  let slot = 0;
  function build(style: FanStyle, addresses: THREE.InstancedBufferAttribute, detailed: boolean) {
    const geometry = buildSpectator(style, detailed);
    geometry.setAttribute("fanAddress", addresses);
    geometries.push(geometry);
    return geometry;
  }

  for (const style of styles) {
    const audience = guests
      .filter((p) => p.style === style)
      .sort((a, b) => a.priority - b.priority);
    const motion = new Map<number, number>();
    for (const front of [true, false]) {
      const section = audience.filter((p) => p.seat.y < 5.4 === front);
      if (!section.length) continue;
      const address = new THREE.InstancedBufferAttribute(new Float32Array(section.length * 2), 2);
      const coarse = build(style, address, false);
      const mesh = new THREE.InstancedMesh(coarse, fabric.material, section.length);
      mesh.name = front ? "Box seats" : "Lower bowl";
      mesh.receiveShadow = true;
      section.forEach((person, i) => {
        const {
          seat: { p, y, yaw, index },
          companion,
        } = person;
        // Reuse takes across rows, retaining opposite conversational partners.
        const key = companion || (index % 2 ? 2 : 3);
        if (!motion.has(key)) motion.set(key, tracks.push(track(style, person)) - 1);
        const row = motion.get(key)!;
        address.setXY(i, row, slot);
        fabric.dress(slot++, style, index);
        const size = tracks[row].size;
        dummy.scale.set(size * (0.92 + 0.115 * visualNoise(index, 25)), size, size);
        dummy.rotation.y = yaw + 0.23 * (visualNoise(index, 29) - 0.5);
        dummy.position.set(p.x, y, p.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 1.4;
      group.add(mesh);
      batches.push({ mesh, coarse, priorities: section.map((p) => p.priority), front });
    }
  }

  const travelers = styles.filter((s) => s.age === "adult" && s.prop === "none");
  const walkers = aisles.map(({ bottom, top }, i) => {
    const style = travelers[i % travelers.length];
    const address = new THREE.InstancedBufferAttribute(new Float32Array([tracks.length, slot]), 2);
    const mesh = new THREE.InstancedMesh(build(style, address, false), fabric.material, 1);
    mesh.name = "Aisle";
    mesh.visible = false;
    mesh.boundingSphere = new THREE.Sphere(
      top.clone().lerp(bottom, 0.5),
      top.distanceTo(bottom) / 2 + 2,
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    tracks.push(track(style));
    fabric.dress(slot++, style, 200 + i);
    group.add(mesh);
    const seconds = Math.hypot(top.x - bottom.x, top.z - bottom.z) / 0.85;
    const heading = Math.atan2(top.x - bottom.x, top.z - bottom.z);
    return { mesh, top, bottom, seconds, heading };
  });
  let quality: StadiumQuality = "medium";
  let last = -Infinity;
  let visible = true;
  let frame: CrowdFrame = { time: 0, anticipation: 0, reaction: 0, reducedMotion: true };
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const box = new THREE.Box3()
    .setFromPoints(seats.map((s) => new THREE.Vector3(s.p.x, s.y, s.p.z)))
    .expandByScalar(2);

  function animate() {
    const { time, reaction, anticipation, reducedMotion, ball, stretch = 0 } = frame;
    const tick = reducedMotion ? -1 : Math.floor((time * hz[quality]) / 1000);
    if (tick === last) return;
    last = tick;
    const ms = reducedMotion ? 0 : (1000 * tick) / hz[quality];
    for (const [i, input] of tracks.entries()) {
      const dx = (ball?.[0] ?? 0) - input.x,
        dz = (ball?.[2] ?? 5) - input.z;
      input.yaw = Math.atan2(dx, dz) - input.heading;
      input.pitch = Math.atan2((ball?.[1] ?? 1) - input.y - 1.15, Math.hypot(dx, dz));
      input.time = ms;
      input.anticipation = anticipation;
      input.reaction = reaction;
      input.stretch = stretch;
      input.music = frame.music;
      input.reducedMotion = reducedMotion;
      writeFanPose(fabric.poses.image.data as Float32Array, i, input);
    }
    fabric.poses.needsUpdate = true;
    walkers.forEach(({ mesh, top, bottom, seconds, heading }, i) => {
      // Down from the concourse, turn by the railing, and retrace the aisle.
      const period = seconds * 2 + 56;
      const age = (ms / 1000 + period * visualNoise(i, 263)) % period;
      mesh.visible = !reducedMotion && age < seconds * 2 + 1;
      if (!mesh.visible) return;
      const p = Math.max(0, 1 - Math.min(1, age / seconds, (seconds * 2 + 1 - age) / seconds));
      dummy.position.lerpVectors(bottom, top, p);
      dummy.scale.setScalar(1);
      dummy.rotation.y =
        heading + Math.PI * (1 - THREE.MathUtils.smoothstep(age, seconds, seconds + 1));
      dummy.updateMatrix();
      mesh.setMatrixAt(0, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  return {
    geometries,
    seatedBatches: batches.map((batch) => [batch.mesh]),
    dispose: fabric.dispose,
    setQuality(value: StadiumQuality) {
      quality = value;
      last = -Infinity;
      for (const batch of batches) {
        const end = batch.priorities.findIndex((p) => p >= density[value]);
        batch.mesh.count = end < 0 ? batch.priorities.length : end;
      }
    },
    setCrowdFrame(value: CrowdFrame) {
      frame = value;
      fabric.setTeams(value.colors);
    },
    setView(camera: THREE.PerspectiveCamera) {
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      const seen = frustum.intersectsBox(box);
      if (seen !== visible) {
        for (const batch of batches) batch.mesh.visible = seen;
        if (!seen) for (const { mesh } of walkers) mesh.visible = false;
        visible = seen;
        last = -Infinity;
      }
      if (!seen) return;
      animate();
      const height =
        2 *
        Math.max(1, box.distanceToPoint(camera.position)) *
        Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      for (const batch of batches) {
        const detail =
          quality !== "low" &&
          height < (batch.front ? 36 : 14) &&
          (quality !== "medium" || batch.front);
        if (detail && !batch.fine) {
          const style = tracks[batch.coarse.getAttribute("fanAddress").getX(0)].style;
          batch.fine = build(
            style,
            batch.coarse.getAttribute("fanAddress") as THREE.InstancedBufferAttribute,
            true,
          );
        }
        batch.mesh.geometry = detail ? batch.fine! : batch.coarse;
      }
    },
  };
}
