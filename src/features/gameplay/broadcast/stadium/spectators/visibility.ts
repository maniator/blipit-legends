import * as THREE from "three";

// Each row is a static seat. Parts share the same transforms, but keep their
// own colors. Detailed spectators use a (motion track, palette) address instead.
function seatBatch(parts: THREE.InstancedMesh[]) {
  const first = parts[0];
  const matrices = first.instanceMatrix.array.slice();
  const indices = new Uint32Array(first.count);
  const bounds = new Float64Array(first.count * 4);
  const matrix = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  for (let i = 0; i < first.count; i++) {
    // Include arms above the head, signs and foam fingers throughout the rise.
    first.getMatrixAt(i, matrix);
    sphere.center.set(0, 1, 0);
    sphere.radius = 1.65;
    sphere.applyMatrix4(matrix);
    sphere.center.toArray(bounds, i * 4);
    bounds[i * 4 + 3] = sphere.radius;
    indices[i] = i;
  }

  const attributes = parts.flatMap((mesh) => {
    const address = mesh.geometry.getAttribute("fanAddress");
    const fields = [mesh.instanceMatrix];
    if (mesh.instanceColor) fields.push(mesh.instanceColor);
    if (address instanceof THREE.InstancedBufferAttribute) fields.push(address);
    return fields.map((field) => {
      field.setUsage(THREE.DynamicDrawUsage);
      return { field, source: field === mesh.instanceMatrix ? matrices : field.array.slice() };
    });
  });

  let occupied = first.count;
  let drawn = first.count;
  return {
    // Capture the normal density selection before overwriting draw counts.
    captureAttendance() {
      occupied = first.count;
    },
    update(frustum: THREE.Frustum) {
      if (
        !parts.some(
          (p) => p.visible && (!p.boundingSphere || frustum.intersectsSphere(p.boundingSphere)),
        )
      )
        return;
      let count = 0;
      let changed = false;
      for (let i = 0; i < occupied; i++) {
        sphere.center.fromArray(bounds, i * 4);
        sphere.radius = bounds[i * 4 + 3];
        if (!frustum.intersectsSphere(sphere)) continue;
        if (indices[count] !== i) changed = true;
        indices[count++] = i;
      }
      for (const part of parts) part.count = count;
      if (!changed && count === drawn) return;
      drawn = count;
      if (!count) return;
      for (const { field, source } of attributes) {
        const stride = field.itemSize;
        for (let i = 0; i < count; i++) {
          const from = indices[i] * stride;
          for (let j = 0; j < stride; j++) field.array[i * stride + j] = source[from + j];
        }
        field.clearUpdateRanges();
        field.addUpdateRange(0, count * stride);
        field.needsUpdate = true;
      }
    },
  };
}

/** Fixed, non-shadow-casting seated meshes are direct children of the park.
 * Aisle walkers and bench players keep their separate animation paths. */
export function createSeatVisibility(group: THREE.Group, batches: THREE.InstancedMesh[][]) {
  const seats = batches.filter((batch) => batch.length > 0).map(seatBatch);
  const frustum = new THREE.Frustum();
  const current = new THREE.Matrix4();
  const previous = new THREE.Matrix4();
  let dirty = true;
  return {
    captureAttendance() {
      for (const batch of seats) batch.captureAttendance();
      dirty = true;
    },
    setView(camera: THREE.PerspectiveCamera) {
      group.updateWorldMatrix(true, false);
      current
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(group.matrixWorld);
      if (!dirty && previous.equals(current)) return;
      dirty = false;
      previous.copy(current);
      frustum.setFromProjectionMatrix(current);
      for (const batch of seats) batch.update(frustum);
    },
  };
}
