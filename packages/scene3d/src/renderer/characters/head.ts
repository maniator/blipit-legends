/**
 * The avatars carry a small head on a long neck. In a cap and collar that reads as a mannequin, so
 * the head sits lower and a little larger, with everything worn on it.
 */
const LOWER = 0.022;
export const LARGER = 0.05;
/** The throat, about which it grows, and the stretch of neck that gives way. */
const THROAT = [0, 1.6, 0.03] as const;
const NECK = [1.5, 1.61] as const;

const ON_HEAD: ReadonlySet<string> = new Set(["head", "cap", "helmet", "catcher_helmet", "mask"]);
export const isOnHead = (part: string): boolean => ON_HEAD.has(part);

export const settleHead = (position: Float32Array): Float32Array => {
  const out = position.slice();
  for (let i = 0; i < out.length; i += 3) {
    const t = Math.min(1, Math.max(0, (out[i + 1] - NECK[0]) / (NECK[1] - NECK[0])));
    const share = t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k++) out[i + k] += (out[i + k] - THROAT[k]) * LARGER * share;
    out[i + 1] -= LOWER * share;
  }
  return out;
};
