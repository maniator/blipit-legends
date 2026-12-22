/** Something that follows a target like a well-damped spring: it sets off and arrives gently. */
export interface Gliding {
  value: number;
  /** Per second. */
  speed: number;
}

/** One step. `time` is about how long it trails behind; it never goes faster than `fastest`. */
export const glide = (
  { value, speed }: Gliding,
  target: number,
  { time, fastest = Infinity, dt }: { time: number; fastest?: number; dt: number },
): Gliding => {
  if (dt <= 0) return { value, speed };
  const k = 2 / time;
  const fade = Math.exp(-k * dt);
  const reach = fastest * time;
  const off = Math.min(reach, Math.max(-reach, value - target));
  const push = (speed + k * off) * dt;
  return { value: value - off + (off + push) * fade, speed: (speed - k * push) * fade };
};
