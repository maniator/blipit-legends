/**
 * Does the game still look like baseball? Plays many full games and compares the
 * rates with real ones. Bands are per team per game, wide enough for one league to
 * differ from another, and narrow enough to catch a change that breaks the balance.
 *
 * To print every rate over a larger sample while tuning:
 *   BALANCE_GAMES=1000 yarn test src/test/calibration/ballInPlayRates.test.ts
 */
import { describe, expect, it } from "vitest";

import type { Rates } from "@test/helpers/measureRates";
import { measureRates } from "@test/helpers/measureRates";
import { metricsMatchup } from "@test/helpers/metricsTeams";

const REPORT_GAMES = Number(process.env.BALANCE_GAMES ?? 0);
const GAMES = REPORT_GAMES || 300;
const TIMEOUT_MS = 600_000;

type Bands = Partial<Record<keyof Rates, [min: number, max: number]>>;

const expectWithin = (rates: Rates, bands: Bands): void => {
  const outside = Object.entries(bands).flatMap(([name, [min, max]]) => {
    const rate = rates[name as keyof Rates];
    return rate >= min && rate <= max ? [] : [`${name} ${rate.toFixed(3)} not in ${min}-${max}`];
  });
  expect(outside).toEqual([]);
};

const report = (label: string, rates: Rates): void => {
  if (!REPORT_GAMES) return;
  const lines = Object.entries(rates).map(([name, rate]) => `${name}: ${rate.toFixed(3)}`);
  process.stdout.write(`\n${label}, ${GAMES} games\n${lines.join("\n")}\n`);
};

describe("ball-in-play rates", () => {
  it(
    "custom teams play like the big leagues",
    () => {
      const rates = measureRates(GAMES, metricsMatchup);
      report("Custom teams", rates);
      expectWithin(rates, {
        runs: [4.1, 5.0],
        singles: [4.9, 5.9],
        doubles: [1.4, 1.9],
        triples: [0.08, 0.24],
        homers: [0.95, 1.35],
        errors: [0.35, 0.65],
        reachedOnError: [0.2, 0.42],
        doublePlays: [0.5, 0.9],
        infieldHits: [0.5, 1.05],
        diveAttempts: [0.8, 1.8],
        sacFlies: [0.12, 0.35],
        hitsPerPa: [0.207, 0.235],
        average: [0.225, 0.265],
        babip: [0.28, 0.31],
        walkPct: [0.08, 0.12],
        strikeoutPct: [0.2, 0.26],
      });
      expect(rates.earnedRuns).toBeLessThan(rates.runs);
      expect(rates.divesMade / rates.diveAttempts).toBeGreaterThan(0.3);
      expect(rates.divesMade / rates.diveAttempts).toBeLessThan(0.6);
    },
    TIMEOUT_MS,
  );

  it(
    "stock teams stay close",
    () => {
      const rates = measureRates(GAMES);
      report("Stock teams", rates);
      // Stock teams walk a third as often as real ones, so fewer runners are on for double plays.
      expectWithin(rates, {
        runs: [3.5, 4.7],
        singles: [4.3, 5.8],
        doubles: [1.4, 2.1],
        triples: [0.1, 0.4],
        homers: [1.1, 1.7],
        errors: [0.3, 0.65],
        babip: [0.28, 0.325],
      });
    },
    TIMEOUT_MS,
  );
});
