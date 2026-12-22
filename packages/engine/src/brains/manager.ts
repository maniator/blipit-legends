import type { Hand, Player, PlayerId, Side, Situation, Strategy, TeamNow } from "../contract";
import { batSide } from "../people";

/*
 * When a manager is asked, and what the computer answers. Conditions and thresholds are the
 * ones Manager Mode uses today; the numbers in the requirements' checklist refer to them.
 * The computer goes by rules alone. It rolls no dice, so the same situation always gets the same
 * decision, and `ManagerSettings` is the only thing that makes one manager differ from another.
 */

const lead = (now: Situation, side: Side): number =>
  now.score[side] - now.score[side === 0 ? 1 : 0];

export const wantsStealAsked = (now: Situation): { from: 1 | 2 } | null => {
  if (now.outs >= 2) return null;
  if (now.bases[0] && !now.bases[1]) return { from: 1 };
  if (now.bases[1] && !now.bases[2]) return { from: 2 };
  return null;
};
export const wantsBuntAsked = (now: Situation): boolean => {
  const ahead = lead(now, now.batting);
  return (
    now.inning >= 6 &&
    ahead <= 0 &&
    ahead >= -2 &&
    now.balls <= 1 &&
    now.strikes <= 1 &&
    ((now.outs === 0 && (now.bases[0] !== null || now.bases[1] !== null)) ||
      (now.outs === 1 && now.bases[1] !== null))
  );
};
export const wantsWalkAsked = (now: Situation): boolean => {
  const ahead = lead(now, now.batting);
  return (
    now.inning >= 7 &&
    now.outs === 2 &&
    !now.bases[0] &&
    (now.bases[1] !== null || now.bases[2] !== null) &&
    Math.abs(ahead) <= 2 &&
    ahead <= 1
  );
};
export const wantsPinchHitterAsked = (now: Situation): boolean =>
  now.inning >= 7 &&
  now.outs < 2 &&
  now.balls === 0 &&
  now.strikes === 0 &&
  (now.bases[1] !== null || now.bases[2] !== null);

/** How good a bat is against this pitcher, for ranking the bench. */
export const batValue = (player: Player, throws: Hand, pitcher: Player): number =>
  player.ratings.contact +
  player.ratings.power * 0.8 +
  (batSide(player, pitcher) === throws ? -2 : 2);

/** Better by enough to act on: the opposite hand is worth it, a point or two of contact isn't. */
export const isBetterBat = (one: Player, other: Player, pitcher: Player): boolean =>
  batValue(one, pitcher.throws, pitcher) - batValue(other, pitcher.throws, pitcher) >= 4;

/** Best bat first. */
export const rankBench = (bench: readonly Player[], pitcher: Player): PlayerId[] =>
  [...bench]
    .map((player, i) => ({ player, i, value: batValue(player, pitcher.throws, pitcher) }))
    .sort((a, b) => b.value - a.value || a.i - b.i)
    .map(({ player }) => player.id);

/** Chance a steal needs before the computer sends the runner. */
export const stealNeeds = (now: Situation, least: number): number => {
  const ahead = lead(now, now.batting);
  // Nobody runs in a game that is already decided, or with the middle of an inning at stake.
  if (ahead <= -4 || ahead >= 5) return 1;
  return least + (now.outs === 0 ? 0.08 : 0.03) + (Math.abs(ahead) > 2 ? 0.06 : 0);
};

/** Late, close, nobody out, and a batter who is no better than the rest of the lineup. */
export const buntBrain = (
  now: Situation,
  batter: Player,
  lineup: readonly Player[],
  pitcher: Player,
): "bunt" | "swingAway" => {
  const ahead = lead(now, now.batting);
  if (now.inning < 7 || now.outs > 0 || ahead < -1 || now.bases[2]) return "swingAway";
  const value = (player: Player) => batValue(player, pitcher.throws, pitcher);
  const average = lineup.reduce((sum, player) => sum + value(player), 0) / lineup.length;
  return value(batter) < average ? "bunt" : "swingAway";
};

/** Put this batter on only when the next one is clearly easier to get out. */
export const walkBrain = (batter: Player, next: Player, pitcher: Player): "walk" | "pitch" =>
  isBetterBat(batter, next, pitcher) ? "walk" : "pitch";

export const strategyBrain = (now: Situation, side: Side): Strategy => {
  const ahead = lead(now, side);
  if (now.inning >= 7) {
    if (ahead <= -2) return "power";
    if (ahead === -1) return "aggressive";
    if (now.outs === 2 && Math.abs(ahead) <= 2) return "aggressive";
  }
  return now.bases[1] || now.bases[2] ? "contact" : "balanced";
};

/** Which reliever comes in now, or null to leave the pitcher in. Asked before each new batter. */
export const hookBrain = (
  now: Situation,
  side: Side,
  team: TeamNow,
  pitcher: Player,
  bullpen: readonly Player[],
  batter: Player,
): PlayerId | null => {
  if (bullpen.length === 0) return null;
  const starter = team.battersFaced > 9 || team.pitches > 40 || now.inning < 6;
  const longest = (starter ? 100 : 32) + (0.5 - team.settings.quickHook) * 50;
  const most = longest + pitcher.ratings.stamina * 0.5;
  const trouble = now.inning >= 7 || Math.abs(lead(now, side)) <= 2 || now.bases.some(Boolean);
  if (team.pitches < (trouble ? most * 0.9 : most)) return null;
  const edge = (p: Player) => (batSide(batter, p) === p.throws ? 0 : 1);
  return bullpen.reduce((best, p) => (edge(p) < edge(best) ? p : best)).id;
};
