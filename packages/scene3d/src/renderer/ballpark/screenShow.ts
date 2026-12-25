import { type Beats, RECORDED, showFor, type ShowKind } from "../../bigscreen";
import { SHOW_BREAKS, type Sponsor } from "../../timeline/commercials";
import type { BoardStats, ScoreboardFeed } from "../types";
import { pick, seedOf } from "./variety";

/** Decides what the big screen shows, from nothing but the scores and counts already revealed. */

export type Shout = "win" | "homerun" | "runs" | "strikeout";

export type Page =
  | { kind: "welcome" }
  | { kind: "batter" }
  | { kind: "break" }
  /** A cartoon race or game for the crowd, `seed` choosing which. */
  | { kind: "show"; seed: string; seconds: number }
  /** The joke commercial, told in time with whoever reads it. */
  | { kind: "commercial"; sponsor: Sponsor; beats: Beats }
  | { kind: "final" }
  /** Asks the home crowd for noise. */
  | { kind: "noise" }
  | { kind: "shout"; shout: Shout; count: number };

export interface Programme {
  /** Takes in the latest score and count. Going to another moment starts afresh, without a shout. */
  follow(feed: ScoreboardFeed, now: number): void;
  /** What to show, and for how long it has been up. */
  at(now: number): { page: Page; since: number };
  /** The next half has not begun. */
  readonly between: boolean;
}

const SHOUT_SECONDS: Record<Shout, number> = {
  win: 14,
  homerun: 10,
  runs: 6,
  strikeout: 4.5,
};
const NOISE_SECONDS = 7;
/** Seconds of score before a show, and of the show, that fit in a break. Fast games have no time. */
const BREAKS = { realistic: { score: 5, show: 16 }, brisk: { score: 3.5, show: 8 } } as const;
/** Seconds of score before a commercial that nobody cues, and how long its last picture stays: `least` in a hurry. */
const AD = { score: 2, hold: 3.6, least: 2 } as const;
/** A voice that falls silent halfway does not keep the screen longer than this. */
const LONGEST_AD = 16;

/** Asking for noise too often would make it mean nothing. */
const NOISE_REST = 150;
const NOISE_LIMIT = 4;

/** The home side needs help: a big pitch to make, or runners waiting to be driven in. */
export const wantsNoise = ({ stats, half, outs, strikes, inning, score }: ScoreboardFeed) => {
  if (!stats || stats.final) return false;
  const apart = Math.abs(score[0] - score[1]);
  if (outs !== 2 || apart > (inning >= 7 ? 3 : 1) || inning < 4) return false;
  return half === 0 ? strikes === 2 : stats.scoringPosition;
};

/** Halves since the game began: 0 is the top of the first. */
const halfOf = ({ inning, half }: ScoreboardFeed): number => inning * 2 + half - 2;
const SHOWS = [
  { kind: "derby", channel: 71 },
  { kind: "caps", channel: 72 },
] as const;

/** The show before this half, if there is one: one race and one cap game a night. */
export const showBefore = (feed: ScoreboardFeed): string | null => {
  const now = halfOf(feed);
  const night = `${feed.game ?? ""}:${feed.away}:${feed.home}`;
  const on = ({ kind, channel }: { kind: ShowKind; channel: number }): boolean => {
    const breaks: readonly number[] = SHOW_BREAKS[kind];
    return breaks[Math.floor(pick(seedOf(night), 0, channel) * breaks.length)] === now;
  };
  const kind = SHOWS.find(on)?.kind;
  if (!kind) return null;
  // Each seed belongs to one kind of show, so look for one of the right kind.
  for (let i = 0; i < 40; i++) if (showFor(`${night}:${i}`) === kind) return `${night}:${i}`;
  return null;
};

/** Good news for the home side between two moments of the game, the biggest first. */
const newsIn = (before: ScoreboardFeed, after: ScoreboardFeed): Page | null => {
  if (!before.stats || !after.stats) return null;
  // Another moment of a saved game, not the next thing that happened.
  if (halfOf(after) - halfOf(before) > 1) return null;
  const runs = after.score[1] - before.score[1];
  if (after.stats.final && !before.stats.final && after.score[1] > after.score[0])
    return { kind: "shout", shout: "win", count: 0 };
  if (after.stats.homers[1] > before.stats.homers[1]) {
    // With other hits in between, nobody can tell whose runs these are.
    const alone = after.stats.hits[1] - before.stats.hits[1] === 1;
    return { kind: "shout", shout: "homerun", count: alone ? runs : 1 };
  }
  if (runs > 0) return { kind: "shout", shout: "runs", count: runs };
  const strikeouts = after.stats.strikeouts[1];
  if (strikeouts > before.stats.strikeouts[1])
    return { kind: "shout", shout: "strikeout", count: strikeouts };
  return null;
};

/** Back in time, or to and from an old play. */
const wentBack = (before: ScoreboardFeed, after: ScoreboardFeed): boolean =>
  after.moment !== before.moment ||
  halfOf(after) < halfOf(before) ||
  after.score.some((runs, team) => runs < before.score[team]!);

/** A pitch has been thrown since. A first pitch hit safely leaves the count as it was. */
const pitched = (before: ScoreboardFeed, after: ScoreboardFeed): boolean => {
  const [was, is] = [before.stats, after.stats];
  if (!was || !is) return false;
  const sum = ({ hits }: BoardStats): number => hits[0] + hits[1];
  const same = was.pitcher.name === is.pitcher.name;
  return sum(is) !== sum(was) || (same && is.pitcher.pitches > was.pitcher.pitches);
};

export const createProgramme = (): Programme => {
  let last: ScoreboardFeed | null = null;
  let standing: { page: Page; since: number } = { page: { kind: "welcome" }, since: 0 };
  let special: { page: Page; since: number; until: number } | null = null;
  let show: { page: Page; since: number; until: number } | null = null;
  let ad: { page: Page & { kind: "commercial" }; since: number; until: number } | null = null;
  let rested = -Infinity;
  let asked = 0;

  /** A commercial that nobody cues, if the break has time for its joke. */
  const runUnread = (feed: ScoreboardFeed, from: number): void => {
    const { commercial, pacing = "realistic", moment } = feed;
    // A highlight ends too soon after its play.
    if (!commercial || moment !== undefined || pacing === "fast" || pacing === "instant") return;
    // A strikeout that ends the half is celebrated first.
    const since = Math.max(from, special?.until ?? 0);
    const beats = RECORDED[commercial];
    const { score, show: seconds } = BREAKS[pacing];
    const latest = standing.since + score + seconds;
    if (since + beats.punch + AD.least > latest) return;
    const until = Math.min(since + beats.punch + AD.hold, latest);
    ad = { page: { kind: "commercial", sponsor: commercial, beats }, since, until };
  };

  const settle = (feed: ScoreboardFeed, now: number): void => {
    const fresh = !feed.balls && !feed.strikes && !feed.outs;
    // Opening a saved game is not the end of a half.
    const turned = Boolean(last?.stats) && halfOf(last!) !== halfOf(feed);
    const waiting = standing.page.kind === "break" && !(last && pitched(last, feed));
    const onBreak = turned || waiting;
    let kind: "welcome" | "batter" | "break" | "final" = "batter";
    if (!feed.stats) kind = "welcome";
    else if (feed.stats.final) kind = "final";
    else if (onBreak && fresh) kind = "break";
    // Skipped from one break straight into the next, that is another break.
    if (kind === standing.page.kind && !(kind === "break" && turned)) return;
    standing = { page: { kind }, since: now };
    show = null;
    ad = null;
    if (kind !== "break") return;
    const seed = showBefore(feed);
    const { pacing = "realistic", commercialLine } = feed;
    if (pacing === "fast" || pacing === "instant") return;
    if (!seed) {
      if (commercialLine === undefined) runUnread(feed, now + AD.score);
      return;
    }
    const { score, show: seconds } = BREAKS[pacing];
    const since = now + score;
    show = { page: { kind: "show", seed, seconds }, since, until: since + seconds };
  };

  /** Takes the commercial's cues from the voice reading it. */
  const listen = (feed: ScoreboardFeed, now: number): void => {
    const { commercial, commercialLine: line, pacing } = feed;
    const before = last?.commercialLine;
    if (pacing === "fast" || pacing === "instant") ad = null;
    if (line === before) return;
    if (line == null) {
      // Cut off before the answer, there is no joke to wait for.
      if (before === 0 || before === 1) ad = null;
      // The voice never came, so the screen goes ahead without it.
      const isWaiting = before === null && line === undefined;
      if (isWaiting && standing.page.kind === "break" && !show) runUnread(feed, now);
      return;
    }
    const isFree = standing.page.kind === "break" && !show;
    if (!isFree || !commercial || pacing === "fast" || pacing === "instant") return;
    if (line === 0) {
      const beats = { asks: Infinity, answers: Infinity, punch: Infinity };
      ad = {
        page: { kind: "commercial", sponsor: commercial, beats },
        since: now,
        until: now + LONGEST_AD,
      };
      return;
    }
    if (!ad) return;
    const t = now - ad.since;
    const { beats, sponsor } = ad.page;
    const { answers, punch } = RECORDED[sponsor];
    const joke = t + punch - answers;
    const heard =
      line === 1
        ? { ...beats, asks: t }
        : { asks: Math.min(beats.asks, t), answers: t, punch: joke };
    const until = line === 1 ? ad.until : ad.since + joke + AD.hold;
    ad = { ...ad, page: { ...ad.page, beats: heard }, until };
  };

  return {
    follow: (feed, now) => {
      if (last && wentBack(last, feed)) {
        last = null;
        special = null;
        standing = { page: { kind: "welcome" }, since: now };
      }
      // By the next pitch the last one is old news, and a call for noise has been answered.
      if (last && pitched(last, feed)) special = null;
      const news = last && newsIn(last, feed);
      const shout = news?.kind === "shout" ? news : null;
      if (shout) special = { page: shout, since: now, until: now + SHOUT_SECONDS[shout.shout] };
      settle(feed, now);
      listen(feed, now);
      last = feed;
      if (shout) return;
      if (!wantsNoise(feed)) {
        // Answered: the big pitch has been thrown.
        if (special?.page.kind === "noise") special = null;
      } else if (
        asked < NOISE_LIMIT &&
        now - rested > NOISE_REST &&
        !(special && now < special.until)
      ) {
        special = { page: { kind: "noise" }, since: now, until: now + NOISE_SECONDS };
        rested = now;
        asked++;
      }
    },
    get between() {
      return standing.page.kind === "break";
    },
    at: (now) => {
      if (special && now < special.until) return special;
      if (standing.page.kind !== "break") return standing;
      if (ad && now >= ad.since && now < ad.until) return ad;
      if (!show) return standing;
      return now >= show.since && now < show.until ? show : standing;
    },
  };
};
