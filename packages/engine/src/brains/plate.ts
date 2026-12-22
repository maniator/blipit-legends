import type { AskMap, PitchPlan, Ratings, Strategy, SwingAnswer } from "../contract";

/** Numbers from 0 up to 1 (or around 0) that stand for a mood. Brains never draw their own. */
export interface PitchMood {
  kind: number;
  side: number;
  height: number;
}

/** What the pitcher throws next, and where to. */
export const pitcherBrain = (
  count: { balls: number; strikes: number },
  ratings: Ratings,
  mood: PitchMood,
): PitchPlan => {
  const behind = count.balls - count.strikes;
  const fastball = 0.54 + behind * 0.08 + ratings.velocity * 0.004;
  const kind =
    mood.kind < fastball
      ? "fastball"
      : mood.kind < fastball + 0.18
        ? "slider"
        : mood.kind < fastball + 0.3
          ? "curveball"
          : "changeup";
  // Ahead in the count, aim at or past the edge. Behind, aim for a strike.
  const edge =
    count.strikes === 2 && count.balls < 3
      ? 1.02
      : behind >= 2
        ? 0.45
        : count.balls === 3
          ? 0.5
          : 0.78;
  const side = mood.side < 0.5 ? -1 : 1;
  const low = kind === "fastball" ? mood.height * 2 - 1 : -0.3 - 0.7 * mood.height;
  return { kind, target: { x: side * edge * (0.55 + 0.45 * mood.height), y: low * edge } };
};

const EAGER: Record<Strategy, number> = {
  balanced: 0,
  aggressive: 0.14,
  patient: -0.14,
  contact: 0.04,
  power: 0.02,
};

/** Swing or not, from what the batter sees on the way in. `timing` is the batter's own guess. */
export const batterBrain = (
  sees: AskMap["swing"]["context"],
  strategy: Strategy,
  timing: number,
  mood: number,
): SwingAnswer => {
  const { seen, balls, strikes, sign } = sees;
  if (sign === "take") return { swing: false };
  const off = Math.max(Math.abs(seen.x), Math.abs(seen.y));
  // Told to bunt, but not at one far outside.
  if (sign === "bunt") return off > 1.4 ? { swing: false } : { swing: "bunt" };
  let limit = 0.99 + EAGER[strategy] + mood * 0.22;
  if (strikes === 2) limit += 0.2;
  else if (strikes === 0 && balls === 0) limit -= 0.34;
  else if (balls === 3) limit -= strikes === 0 && sign !== "swing" ? 0.9 : 0.25;
  else if (balls > strikes) limit -= 0.1;
  if (sign === "protect") limit += 0.3;
  if (off > limit) return { swing: false };
  return { swing: true, at: timing, aim: { x: seen.x, y: seen.y } };
};
