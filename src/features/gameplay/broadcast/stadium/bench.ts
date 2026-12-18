import * as THREE from "three";

import type { CrowdFrame } from "./crowdMotion";
import { createFanFabric } from "./spectators/fabric";
import type { FanStyle } from "./spectators/fan";
import { buildSpectator } from "./spectators/person";
import { type FanPoseInput, writeFanPose } from "./spectators/pose";
import { batch, type Part } from "./venueParts";

const uniforms: Partial<FanStyle>[] = [
  { beard: "moustache", prop: "glove" },
  { shirt: "jacket", age: "senior", build: "average" },
  { beard: "beard", hair: "curls" },
  { build: "slim", prop: "drink" },
  { shirt: "jacket", hair: "long", shades: true },
];

/** Anonymous bench staff, with no duplicated lineup IDs, jersey numbers
 * or on-field roles. Both dugouts share geometry, pose and wardrobe atlases. */
export function createBench(group: THREE.Group, seats: Part[]) {
  const fabric = createFanFabric(seats.length, seats.length);
  const people: FanPoseInput[] = [];
  const rows: number[] = [];
  for (const [styleIndex, variant] of uniforms.entries()) {
    const style: FanStyle = {
      seed: 305 + styleIndex,
      sex: "male",
      age: "adult",
      build: "athletic",
      beard: "none",
      hair: "short",
      cap: true,
      shades: false,
      shirt: "jersey",
      pants: "jeans",
      team: "home",
      prop: "none",
      ...variant,
    };
    const geometry = buildSpectator(style, true);
    const selected: Part[] = [];
    const addresses: number[] = [];
    for (const [i, seat] of seats.entries()) {
      const home = seat.at[0] < 0;
      if ((i + (home ? 2 : 0)) % uniforms.length !== styleIndex) continue;
      const member: FanStyle = { ...style, team: home ? "home" : "away" };
      const seed = 1179 + i;
      fabric.dress(i, member, seed, true);
      addresses.push(i, i);
      selected.push(seat);
      rows.push(i);
      people.push({
        style: member,
        size: seat.size[1],
        seed,
        time: 0,
        reaction: 0,
        anticipation: 0,
        stretch: 0,
        yaw: 0,
        pitch: 0,
        walking: false,
        companion: (i % 2 === 0) === home ? -1 : 1,
        reducedMotion: false,
      });
    }
    geometry.setAttribute(
      "fanAddress",
      new THREE.InstancedBufferAttribute(new Float32Array(addresses), 2),
    );
    const mesh = batch(group, "Dugout uniforms", fabric.material, selected, geometry);
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 1.1;
  }
  let last = -Infinity;
  function update(frame: CrowdFrame) {
    fabric.setTeams(frame.colors);
    const tick = frame.reducedMotion ? -1 : Math.floor(frame.time / 50);
    if (tick === last) return;
    last = tick;
    const [x, y, z] = frame.ball ?? [0, 1, 5];
    for (const [index, person] of people.entries()) {
      const row = rows[index];
      const { at, yaw } = seats[row];
      const dx = x - at[0],
        dz = z - at[2];
      person.time = Math.max(0, tick * 50);
      person.anticipation = frame.anticipation;
      person.reaction = frame.reaction;
      // A few players loosen up at any one time. As the pitch gathers
      // attention they lower their hands and follow the live ball.
      const period = 24100 + ((row * 7193) % 14700);
      const phase = (person.time + row * 11317) % period;
      const attention = Math.max(frame.anticipation, Math.abs(frame.reaction));
      person.stretch =
        frame.reducedMotion || person.style.prop === "drink"
          ? 0
          : (1 - attention) *
            THREE.MathUtils.smoothstep(phase, 0, 1360) *
            (1 - THREE.MathUtils.smoothstep(phase, 2600, 4020));
      person.music = frame.music;
      person.yaw = Math.atan2(dx, dz) - (yaw ?? 0);
      person.pitch = Math.atan2(y - 1.2, Math.hypot(dx, dz));
      person.reducedMotion = frame.reducedMotion;
      writeFanPose(fabric.poses.image.data as Float32Array, row, person);
    }
    fabric.poses.needsUpdate = true;
  }
  update({ time: 0, reaction: 0, anticipation: 0, reducedMotion: true });
  return { update, dispose: fabric.dispose };
}
