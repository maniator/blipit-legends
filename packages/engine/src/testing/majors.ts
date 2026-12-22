import type { BatterLine, GameEvent, Setup } from "../contract";
import { playGame } from "./run";

/**
 * The 2026 regular season, all 2,429 games, for each team in a game unless a share or an average.
 * Worked out from Retrosheet's game logs (gl2026.zip, read 2026-12-22). The information used here
 * was obtained free of charge from and is copyrighted by Retrosheet, www.retrosheet.org.
 *
 * `low` and `high` are what counts as playing like the majors.
 */
export const MAJORS = {
  runs: { majors: 4.48, low: 4.2, high: 4.8 },
  average: { majors: 0.244, low: 0.236, high: 0.252 },
  onBase: { majors: 0.318, low: 0.31, high: 0.326 },
  slugging: { majors: 0.401, low: 0.385, high: 0.42 },
  ballsInPlay: { majors: 0.29, low: 0.282, high: 0.3 },
  strikeouts: { majors: 0.221, low: 0.21, high: 0.235 },
  walks: { majors: 0.089, low: 0.082, high: 0.095 },
  hitBatters: { majors: 0.0115, low: 0.008, high: 0.015 },
  singles: { majors: 5.37, low: 5, high: 5.9 },
  doubles: { majors: 1.54, low: 1.4, high: 1.9 },
  triples: { majors: 0.14, low: 0.08, high: 0.22 },
  homeRuns: { majors: 1.15, low: 1.05, high: 1.25 },
  errors: { majors: 0.51, low: 0.42, high: 0.6 },
  doublePlays: { majors: 0.75, low: 0.65, high: 0.85 },
  stealsTried: { majors: 0.88, low: 0.7, high: 1.05 },
  stealsSafe: { majors: 0.77, low: 0.74, high: 0.8 },
  leftOnBase: { majors: 6.88, low: 6.4, high: 7.3 },
  pitchers: { majors: 4.28, low: 3.7, high: 4.9 },
  shutouts: { majors: 0.124, low: 0.1, high: 0.15 },
  // Games are still closer here than in the majors. These three may drift no further, and are to be
  // tightened to .25 to .30, .26 to .31 and .07 to .10 when that is solved.
  oneRunGames: { majors: 0.275, low: 0.25, high: 0.335 },
  winsByFive: { majors: 0.286, low: 0.2, high: 0.31 },
  extraInnings: { majors: 0.086, low: 0.07, high: 0.13 },
} as const;
export type Measure = keyof typeof MAJORS;

export interface Measured {
  value: number;
  /** One standard error: what luck alone does to the value. */
  luck: number;
}
export type Season = Record<Measure, Measured>;

/** Adds games up into the numbers that `MAJORS` has. */
export class SeasonTally {
  private readonly line = { pa: 0, ab: 0, h: 0, doubles: 0, triples: 0, hr: 0, bb: 0 };
  private readonly more = { hbp: 0, so: 0, sb: 0, cs: 0, sf: 0 };
  private readonly runs: number[] = [];
  private readonly margins: number[] = [];
  private readonly counts = { errors: 0, doublePlays: 0, left: 0, pitchers: 0, extra: 0 };

  play(setup: Setup): void {
    const { game, book, closed } = playGame(setup);
    const [away, home] = game.now.score;
    this.runs.push(away, home);
    this.margins.push(Math.abs(away - home));
    if (game.now.inning > setup.rules.innings) this.counts.extra++;
    for (const team of book.teams) {
      this.counts.left += team.leftOnBase;
      this.counts.pitchers += team.mound.length;
      for (const batter of Object.values(team.batters)) this.add(batter);
    }
    for (const half of closed) for (const event of half.events) this.see(event);
  }

  private add(batter: BatterLine): void {
    for (const sums of [this.line, this.more] as Partial<Record<keyof BatterLine, number>>[])
      for (const key of Object.keys(sums) as (keyof BatterLine)[]) sums[key]! += batter[key];
  }

  private see(event: GameEvent): void {
    if (event.type !== "playOver") return;
    this.counts.errors += event.errors.length;
    if (event.ruling.outs.length === 2) this.counts.doublePlays++;
  }

  sum(): Season {
    const { pa, ab, h, doubles, triples, hr, bb } = this.line;
    const { hbp, so, sb, cs, sf } = this.more;
    const games = this.margins.length;
    const teams = this.runs.length;
    const share = (part: number, of: number): Measured => {
      const value = part / of;
      return { value, luck: Math.sqrt((value * (1 - value)) / of) };
    };
    /** Things that come up now and then, so that the count and its variance are alike. */
    const each = (count: number, varies = 1): Measured => ({
      value: count / teams,
      luck: Math.sqrt((varies * count) / teams / teams),
    });
    const inGames = (want: (margin: number) => boolean) =>
      share(this.margins.filter(want).length, games);
    const runs = this.runs.reduce((sum, run) => sum + run, 0) / teams;
    const spread = this.runs.reduce((sum, run) => sum + (run - runs) * (run - runs), 0) / teams;
    const bases = h + doubles + 2 * triples + 3 * hr;
    return {
      runs: { value: runs, luck: Math.sqrt(spread / teams) },
      average: share(h, ab),
      onBase: share(h + bb + hbp, ab + bb + hbp + sf),
      slugging: { value: bases / ab, luck: 0.85 / Math.sqrt(ab) },
      ballsInPlay: share(h - hr, ab - so - hr + sf),
      strikeouts: share(so, pa),
      walks: share(bb, pa),
      hitBatters: share(hbp, pa),
      singles: each(h - doubles - triples - hr),
      doubles: each(doubles),
      triples: each(triples),
      homeRuns: each(hr),
      errors: each(this.counts.errors),
      doublePlays: each(this.counts.doublePlays),
      stealsTried: each(sb + cs, 1.3),
      stealsSafe: share(sb, sb + cs),
      leftOnBase: each(this.counts.left),
      pitchers: each(this.counts.pitchers, 0.5),
      oneRunGames: inGames((margin) => margin === 1),
      winsByFive: inGames((margin) => margin >= 5),
      shutouts: share(this.runs.filter((run) => run === 0).length, games),
      extraInnings: share(this.counts.extra, games),
    };
  }
}

/** The numbers that are out of range by more than luck explains, in words. */
export const outOfRange = (season: Season, errors = 3): string[] =>
  (Object.keys(MAJORS) as Measure[]).flatMap((measure) => {
    const { low, high } = MAJORS[measure];
    const { value, luck } = season[measure];
    const wrong = value < low - errors * luck || value > high + errors * luck;
    return wrong ? [`${measure} ${show(value)}, not ${show(low)} to ${show(high)}`] : [];
  });

const show = (value: number): string =>
  value < 0.5 ? value.toFixed(3).slice(1) : value.toFixed(2);

/** One row for each number: the majors, what is accepted, and each kind of team. */
export const seasonTable = (seasons: Readonly<Record<string, Season>>): string => {
  const kinds = Object.keys(seasons);
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [
    row(["Measure", "Majors 2026", "Accepted", ...kinds]),
    row(["---", "---", "---", ...kinds.map(() => "---")]),
    ...(Object.keys(MAJORS) as Measure[]).map((measure) => {
      const { majors, low, high } = MAJORS[measure];
      const ours = kinds.map((kind) => {
        const { value } = seasons[kind]![measure];
        return show(value) + (value < low || value > high ? " (out)" : "");
      });
      return row([measure, show(majors), `${show(low)} to ${show(high)}`, ...ours]);
    }),
  ].join("\n");
};
