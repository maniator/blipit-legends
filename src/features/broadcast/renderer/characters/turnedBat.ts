import type { PartGeometry } from "./assets";

/**
 * A bat comes off a lathe, so it is made like that here. The model file only has a few of its
 * corners left, which show as a crumpled knob whenever the camera is on a hitter's hands.
 */

/** Corners around half of it: front and back are painted apart. */
const HALF = 10;
/**
 * A 33.5 inch wooden bat: metres up from the middle of the bottom hand, and radius. A row that
 * is given twice in one place makes a sharp edge.
 */
export const BAT_PROFILE = [
  [-0.075, 0], [-0.075, 0.014], [-0.0742, 0.0195], [-0.072, 0.0232], [-0.0685, 0.0247],
  [-0.0645, 0.0243], [-0.061, 0.0222], [-0.0575, 0.019], [-0.053, 0.0163], [-0.046, 0.0142],
  [-0.036, 0.013], [0.025, 0.0122], [0.085, 0.0122], [0.145, 0.0125], [0.205, 0.0135],
  [0.265, 0.015], [0.32, 0.0174], [0.375, 0.0205], [0.425, 0.0239], [0.475, 0.027],
  [0.52, 0.0294], [0.565, 0.0312], [0.645, 0.0328], [0.725, 0.0329], [0.755, 0.0325],
  [0.7655, 0.031], [0.772, 0.0282], [0.7748, 0.0245], [0.7755, 0.0205], [0.7745, 0.0165],
  [0.769, 0.013], [0.762, 0.008], [0.76, 0],
] as const; // prettier-ignore
/**
 * Where the painted wood is on the sheet: the middle of the front, which has the maker's mark, and
 * of the back, and how much of the sheet a metre takes across the bat and up along it.
 */
const WOOD = { middles: [0.027, 0.085], across: [0.45, -0.45], from: 0.014, along: 0.465 } as const;
const KNOB = -0.063;

const turned = new WeakMap<PartGeometry, PartGeometry>();

/** The bat of the model file, round. It keeps its place in the hand and its paint. */
export const turnedBat = (bat: PartGeometry): PartGeometry => {
  const known = turned.get(bat);
  if (known) return known;
  const rows = BAT_PROFILE.length;
  const across = HALF * 2;
  const count = rows * across;
  const out: PartGeometry = {
    ...bat,
    count,
    position: new Float32Array(count * 3),
    normal: new Float32Array(count * 3),
    uv: new Float32Array(count * 2),
    skinIndex: new Uint8Array(count * 4),
    skinWeight: new Float32Array(count * 4),
    zone: new Uint8Array(count).fill(bat.zone[0]),
    index: new Uint16Array((rows - 1) * (HALF - 1) * 2 * 6),
    shapes: new Map(),
  };
  BAT_PROFILE.forEach(([up, radius], row) => {
    const [below, above] = [
      BAT_PROFILE[Math.max(0, row - 1)],
      BAT_PROFILE[Math.min(rows - 1, row + 1)],
    ];
    const [rise, spread] = [above[0] - below[0], above[1] - below[1]];
    const steep = Math.hypot(rise, spread);
    for (let s = 0; s < across; s++) {
      const i = row * across + s;
      const back = s >= HALF ? 1 : 0;
      const turn = (((s % HALF) / (HALF - 1)) * 2 - 1) * (Math.PI / 2);
      const [x, z] = [Math.sin(turn + back * Math.PI), Math.cos(turn + back * Math.PI)];
      out.position.set([x * radius, up, z * radius], i * 3);
      out.normal.set([(x * rise) / steep, -spread / steep, (z * rise) / steep], i * 3);
      const u = WOOD.middles[back] + turn * radius * WOOD.across[back];
      out.uv.set([u, WOOD.from + Math.max(0, up - KNOB) * WOOD.along], i * 2);
      out.skinIndex.set(bat.skinIndex.subarray(0, 4), i * 4);
      out.skinWeight.set(bat.skinWeight.subarray(0, 4), i * 4);
    }
  });
  let f = 0;
  for (let row = 0; row < rows - 1; row++)
    for (let s = 0; s < across; s++) {
      if (s % HALF === HALF - 1) continue;
      const a = row * across + s;
      out.index.set([a, a + 1, a + across, a + 1, a + across + 1, a + across], f);
      f += 6;
    }
  turned.set(bat, out);
  return out;
};
