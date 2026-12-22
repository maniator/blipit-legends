import type { ScoreboardFeed } from "../types";

/** Decides what the big screen shows, from nothing but the scores and counts already revealed. */

export type Shout = "homerun" | "runs" | "strikeout";

export type Page =
  | { kind: "welcome" }
  | { kind: "batter" }
  | { kind: "break" }
  /** A cartoon race or game for the crowd, `seed` choosing which. */
  | { kind: "show"; seed: string }
  | { kind: "final" }
  /** Asks the home crowd for noise. */
  | { kind: "noise" }
  | { kind: "shout"; shout: Shout; count: number };

export interface Programme {
  /** Takes in the latest score and count. Going back in time starts afresh, without a shout. */
  follow(feed: ScoreboardFeed, now: number): void;
  /** What to show, and for how long it has been up. */
  at(now: number): { page: Page; since: number };
}

const SHOUT_SECONDS: Record<Shout, number> = { homerun: 10, runs: 6, strikeout: 4.5 };
const NOISE_SECONDS = 7;
/** The score comes first, then the show, once in every so many breaks. */
const SCORE_SECONDS = 5;
export const SHOW_SECONDS = 16;
const SHOW_EVERY = 3;
/** Asking for noise too often would make it mean nothing. */
const NOISE_REST = 50;

/** The home side needs help: a big pitch to make, or runners waiting to be driven in. */
export const wantsNoise = ({ stats, half, outs, strikes, inning, score }: ScoreboardFeed) => {
  if (!stats || stats.final || Math.abs(score[0] - score[1]) > 4) return false;
  const late = inning >= 6;
  if (half === 0) return strikes === 2 && (outs === 2 || late);
  return stats.scoringPosition && (outs === 2 || late);
};

/** Good news for the home side between two moments of the game, the biggest first. */
const newsIn = (before: ScoreboardFeed, after: ScoreboardFeed): Page | null => {
  if (!before.stats || !after.stats) return null;
  const runs = after.score[1] - before.score[1];
  if (after.stats.homers[1] > before.stats.homers[1])
    return { kind: "shout", shout: "homerun", count: runs };
  if (runs > 0) return { kind: "shout", shout: "runs", count: runs };
  const strikeouts = after.stats.strikeouts[1];
  if (strikeouts > before.stats.strikeouts[1])
    return { kind: "shout", shout: "strikeout", count: strikeouts };
  return null;
};

const wentBack = (before: ScoreboardFeed, after: ScoreboardFeed): boolean =>
  after.inning * 2 + after.half < before.inning * 2 + before.half ||
  after.score.some((runs, team) => runs < before.score[team]!);

export const createProgramme = (): Programme => {
  let last: ScoreboardFeed | null = null;
  let standing: { page: Page; since: number } = { page: { kind: "welcome" }, since: 0 };
  let special: { page: Page; since: number; until: number } | null = null;
  let show: { page: Page; since: number } | null = null;
  let rested = -Infinity;

  const settle = (feed: ScoreboardFeed, now: number): void => {
    const fresh = !feed.balls && !feed.strikes && !feed.outs;
    const turned = last !== null && (last.half !== feed.half || last.inning !== feed.inning);
    const onBreak = turned || (standing.page.kind === "break" && fresh);
    let kind: "welcome" | "batter" | "break" | "final" = "batter";
    if (!feed.stats) kind = "welcome";
    else if (feed.stats.final) kind = "final";
    else if (onBreak && fresh) kind = "break";
    if (kind === standing.page.kind) return;
    standing = { page: { kind }, since: now };
    const half = feed.inning * 2 + feed.half;
    const page: Page = { kind: "show", seed: `${feed.away}:${feed.home}:${half}` };
    show =
      kind === "break" && half % SHOW_EVERY === 0 ? { page, since: now + SCORE_SECONDS } : null;
  };

  return {
    follow: (feed, now) => {
      if (last && wentBack(last, feed)) {
        last = null;
        special = null;
      }
      const news = last && newsIn(last, feed);
      settle(feed, now);
      last = feed;
      if (news?.kind === "shout") {
        special = { page: news, since: now, until: now + SHOUT_SECONDS[news.shout] };
      } else if (!wantsNoise(feed)) {
        // Answered: the big pitch has been thrown.
        if (special?.page.kind === "noise") special = null;
      } else if (now - rested > NOISE_REST && !(special && now < special.until)) {
        special = { page: { kind: "noise" }, since: now, until: now + NOISE_SECONDS };
        rested = now;
      }
    },
    at: (now) => {
      if (special && now < special.until) return special;
      if (!show || standing.page.kind !== "break") return standing;
      const { since } = show;
      return now >= since && now < since + SHOW_SECONDS ? show : standing;
    },
  };
};
