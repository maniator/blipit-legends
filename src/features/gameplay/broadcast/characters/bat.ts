import {
  DataTexture,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  Vector2,
} from "three";

export const BAT_LENGTH = 0.837;
const length = BAT_LENGTH;
const knob = 0.023;
const lip = 0.027;
const span = knob + length + lip;
const turn = Math.PI * 2;

/** Unwrap one ash billet along its axis, with overlapping tape winding
 * around the handle. No simulation randomness or per-frame canvas work. */
export function batFinish() {
  const width = 128;
  const height = 512;
  const data = new Uint8Array(width * height * 4);
  const grain = Array.from({ length: width }, (_, x) => {
    const a = turn * ((x + 0.5) / width);
    return 4.2 * Math.cos(a) + 0.6 * Math.cos(2 * a);
  });
  for (let y = 0; y < height; y++) {
    const station = ((y + 0.5) / height) * span - knob;
    const drift = 0.52 * Math.sin(7 * station) + 0.09 * Math.cos(26 * station);
    const radial = Math.min(1, 1 + station / knob, 1 + (length - station) / lip);
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      const u = (x + 0.5) / width;
      const seed = Math.imul(y * width + x + 1, 0x9e3779b1);
      const noise = (Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 28) - 7;
      if (station > 0.023 && station < 0.257) {
        const overlap = (station / 0.014 - u) % 1;
        const seam = overlap < 0.12 ? -19 : overlap < 0.22 ? 11 : 0;
        const weave = 52 + seam + noise;
        data[i] = weave;
        data[i + 1] = weave + 4;
        data[i + 2] = weave + 9;
      } else {
        const angle = turn * u;
        // A longitudinal cut through the rings leaves broad arcs on the
        // face grain, with narrower parallel lines on either side.
        const rings = grain[x] * radial + drift;
        const latewood = Math.max(0, Math.sin(turn * rings));
        const fiber = radial * (5 * Math.sin(angle * 33 + drift) + noise * 0.6);
        const tone = fiber - 19 * latewood ** 5;
        data[i] = 183 + tone;
        data[i + 1] = 137 + tone;
        data[i + 2] = 86 + 0.8 * tone;
      }
      data[i + 3] = 255;
    }
  }
  const map = new DataTexture(data, width, height);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function baseballBat(map: Texture) {
  // Distances are in metres along the rigid grip-to-barrel axis. The
  // contact region stays at 32–33 mm radius. The lip surrounds a shallow cup.
  const points = [
    [0, 0],
    [knob, 0],
    [0.027, 0.003],
    [0.027, 0.011],
    [0.019, 0.018],
    [0.015, 0.025],
    [0.014, 0.19],
    [0.017, 0.3],
    [0.024, 0.48],
    [0.031, 0.6],
    [0.033, 0.72],
    [0.032, 0.813],
    [0.031, 0.828],
    [lip, length],
    [0.022, length],
    [0.017, 0.822],
    [0, 0.819],
  ];
  const geometry = new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    24,
  );
  const { position, uv } = geometry.attributes;
  // Unwrap both end faces radially and map the rest by distance so the
  // tape has a constant pitch along the handle, independent of lathe rows.
  const rim = points.findIndex(([, y]) => y === length);
  for (let i = 0; i < position.count; i++) {
    const row = i % points.length;
    const [radius, y] = points[row];
    const station = y === 0 ? radius - knob : row > rim ? length + lip - radius : y;
    uv.setY(i, (station + knob) / span);
  }
  const bat = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.48 }));
  bat.name = "baseballBat";
  return bat;
}
