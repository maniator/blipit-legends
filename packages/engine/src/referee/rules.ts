import type { Call, Launch, Rules, Situation } from "../contract";

/** Balls and strikes after a call, and what it does to the batter. */
export const countAfter = (
  before: { balls: number; strikes: number },
  call: Exclude<Call, "inPlay" | "hitBatter">,
  bunting: boolean,
): { balls: number; strikes: number; ends: "walk" | "strikeout" | null } => {
  if (call === "ball") {
    const balls = before.balls + 1;
    return { balls, strikes: before.strikes, ends: balls >= 4 ? "walk" : null };
  }
  // A foul can't be strike three, unless it was a bunt.
  const strikes =
    call === "foul" && !bunting ? Math.min(2, before.strikes + 1) : before.strikes + 1;
  return { balls: before.balls, strikes, ends: strikes >= 3 ? "strikeout" : null };
};

/** A batter may run on a third strike the catcher drops with first base open, or with two out. */
export const canRunOnStrikeThree = (now: Situation): boolean =>
  now.outs === 2 || now.bases[0] === null;

/** An easy infield pop with a force at third and under two out: the batter is out at once. */
export const isInfieldFly = (
  now: Situation,
  launch: Launch,
  carry: number,
  bunt: boolean,
): boolean =>
  !bunt &&
  now.outs < 2 &&
  now.bases[0] !== null &&
  now.bases[1] !== null &&
  launch.angle > 45 &&
  carry < 52;

export type AfterPlay = "goOn" | "halfOver" | "gameOver";

export const afterPlay = (now: Situation, rules: Rules): AfterPlay => {
  const last = now.inning >= rules.innings;
  const [away, home] = now.score;
  if (last && now.batting === 1 && home > away) return "gameOver";
  if (now.outs < 3) return "goOn";
  if (last && now.batting === 0 && home > away) return "gameOver";
  if (last && now.batting === 1 && home !== away) return "gameOver";
  return "halfOver";
};
