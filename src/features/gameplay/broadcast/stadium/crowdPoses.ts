import * as THREE from "three";

const xAxis = new THREE.Vector3(1, 0, 0);
const yAxis = new THREE.Vector3(0, 1, 0);

/** The two spectator LODs are decimated in the same seated bind pose, facing +Z.
 * Reconstruct the shoulder and elbow pivots in metres once for each shared mesh.
 * The two targets also carry the rotated normals for stadium lighting. */
function armPose(point: THREE.Vector3, normal: THREE.Vector3, raised: boolean) {
  const side = Math.sign(point.x);
  const shoulder = new THREE.Vector3(side * 0.164, 0.949, -0.03);
  const elbow = new THREE.Vector3(side * 0.152, 0.717, 0.008);
  const upperAngle = raised ? -2.59 : -0.71;
  const lowerAngle = raised ? -1.66 : -1.23;
  const inward = raised ? 0 : -side * 0.74;

  const upper = (v: THREE.Vector3) => v.clone().applyAxisAngle(xAxis, upperAngle);
  const lower = (v: THREE.Vector3) =>
    v.clone().applyAxisAngle(xAxis, lowerAngle).applyAxisAngle(yAxis, inward);
  const arm = upper(point.clone().sub(shoulder)).add(shoulder);
  const joint = upper(elbow.clone().sub(shoulder)).add(shoulder);
  const forearm = lower(point.clone().sub(elbow)).add(joint);
  const bend = THREE.MathUtils.smoothstep(point.z, 0.03, 0.19);
  return {
    offset: arm.lerp(forearm, bend).sub(point),
    normal: upper(normal).lerp(lower(normal), bend).normalize().sub(normal),
  };
}

function armWeight(name: string, { x, y, z }: THREE.Vector3) {
  if (name === "SpectatorSkin" && y > 0.44 && y < 0.95)
    return 1 - THREE.MathUtils.smoothstep(y, 0.86, 0.95);
  if (name === "SpectatorUniform" && y > 0.79 && y < 1 && z < 0.06)
    return (
      THREE.MathUtils.smoothstep(Math.abs(x), 0.11, 0.18) *
      (1 - THREE.MathUtils.smoothstep(y, 0.84, 1))
    );
  return 0;
}

export function prepareCrowdPoses(geometry: THREE.BufferGeometry) {
  const points = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  // Shared half-float pose data costs 28 bytes per source vertex, independent
  // of spectator count. Offsets remain below one metre in the seated model.
  const body = new THREE.Float16BufferAttribute(new Uint16Array(points.count * 2), 2);
  const target = () => new THREE.Float16BufferAttribute(new Uint16Array(points.count * 3), 3);
  const clap = target(),
    lift = target(),
    clapNormals = target(),
    liftNormals = target();
  const point = new THREE.Vector3(),
    normal = new THREE.Vector3();
  for (let i = 0; i < points.count; i++) {
    point.fromBufferAttribute(points, i);
    const arm = armWeight(geometry.name, point);
    // Hips move off the cushion, while knees and shoes stay planted.
    const thigh = 1 - THREE.MathUtils.smoothstep(point.z, 0.04, 0.34);
    const upper =
      arm || point.y > 0.67 ? 1 : thigh * THREE.MathUtils.smoothstep(point.y, 0.27, 0.48);
    const palm = Math.sign(point.x) * arm * THREE.MathUtils.smoothstep(point.z, 0.06, 0.32);
    body.setXY(i, upper, palm);
    if (!arm) continue;
    normal.fromBufferAttribute(normals, i);
    const contact = armPose(point, normal, false),
      salute = armPose(point, normal, true);
    const write = (attribute: THREE.BufferAttribute, v: THREE.Vector3) =>
      attribute.setXYZ(i, arm * v.x, arm * v.y, arm * v.z);
    write(clap, contact.offset);
    write(lift, salute.offset);
    write(clapNormals, contact.normal);
    write(liftNormals, salute.normal);
  }
  geometry.setAttribute("crowdBody", body);
  geometry.setAttribute("crowdClap", clap);
  geometry.setAttribute("crowdLift", lift);
  geometry.setAttribute("crowdClapNormal", clapNormals);
  geometry.setAttribute("crowdLiftNormal", liftNormals);
}
