/**
 * Round-robin schedule generator for League Mode.
 *
 * Produces a deterministic list of SeasonGameRecord rows from a set of season
 * team IDs, a games-per-team count, and a series length — using an isolated
 * sub-PRNG so that the schedule is reproducible and decoupled from any other
 * PRNG consumer in the app.
 *
 * Determinism contracts (binding — see _bmad-output/planning-artifacts/league-mode-distillate/02-data-model-routing-schedule.md):
 *   - teamIds are taken in the order given (never use Set/Map iteration). Before
 *     REPEATABLE_SEASON_RULESET they are lex-sorted first, which let random IDs into the schedule.
 *   - Sub-PRNG key: `${masterSeed}:schedule`, seeded as:
 *       mulberry32(parseInt(fnv1a(`${masterSeed}:schedule`), 16) >>> 0)
 *   - It uses its own PRNG, so it never perturbs the global game PRNG.
 *   - seriesId is constructed deterministically from the place in the schedule, or before
 *     REPEATABLE_SEASON_RULESET from team IDs + round index (no PRNG calls for it).
 */
import { fnv1a, seededRandom } from "../base";
import { divisionRounds } from "./divisionRounds";
import { evenHomeRounds } from "./evenHomeRounds";
import { EVEN_HOME_GAMES_RULESET, REPEATABLE_SEASON_RULESET } from "./rulesetVersion";
import { deriveScheduledGameSeed } from "./scheduledGameSeed";
import { scheduledGameSeed } from "./seasonSeed";
import type { ScheduleRound, SeasonGameRecord } from "./types";

// ---------------------------------------------------------------------------
// Berger circle round-robin builder
// ---------------------------------------------------------------------------

/**
 * Builds balanced round-robin rounds using the circle (Berger table) method.
 *
 * For even N: produces N-1 rounds, each with N/2 matchups — every team plays
 * exactly once per round (no byes, no double-booking).
 * For odd N: adds a virtual "__bye__" to make N+1 (even), producing N rounds
 * with floor(N/2) real matchups per round — each team gets exactly 1 bye.
 *
 * Pairs within each round are yielded as [teamA, teamB] where A < B (lex).
 * coinFlipRounds decides who is home.
 *
 * All iteration uses sorted arrays — no Set/Map order dependency.
 */
function buildBergerRounds(sorted: string[]): Array<Array<[string, string]>> {
  const n = sorted.length;
  const isOdd = n % 2 !== 0;
  // For odd N, append a null sentinel to make the count even.
  const teams: (string | null)[] = isOdd ? [...sorted, null] : [...sorted];
  const total = teams.length; // always even

  const fixed = teams[0];
  // rotating is the mutable part of the circle
  const rotating: (string | null)[] = teams.slice(1);
  const rounds: Array<Array<[string, string]>> = [];

  for (let r = 0; r < total - 1; r++) {
    const circle: (string | null)[] = [fixed, ...rotating];
    const round: Array<[string, string]> = [];

    for (let i = 0; i < total / 2; i++) {
      const t1 = circle[i];
      const t2 = circle[total - 1 - i];
      // Skip any matchup involving the bye slot.
      if (t1 !== null && t2 !== null) {
        // Always store in lex order for deterministic seriesId construction.
        round.push(t1 < t2 ? [t1, t2] : [t2, t1]);
      }
    }

    rounds.push(round);

    // Rotate the non-fixed portion one step clockwise.
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  return rounds;
}

/** Ruleset 1: a coin flip per series decides who is home, so a team could host 2 games or 12. */
function coinFlipRounds(
  sorted: string[],
  meetingsPerPair: number,
  random: () => number,
): ScheduleRound[] {
  const pairings = buildBergerRounds(sorted);
  return Array.from({ length: meetingsPerPair }, () =>
    pairings.map((round) =>
      round.map(([a, b]) => (random() < 0.5 ? { home: a, away: b } : { home: b, away: a })),
    ),
  ).flat();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface GenerateScheduleInput {
  /** The season's own seed, the same one for all its leagues. */
  masterSeed: string;
  /** Which league of the season this is, from 0 up. Two leagues must not have the same one. */
  leagueIndex: number;
  /** The rules the season is played by. They decide how home games are shared out. */
  rulesetVersion: number;
  /**
   * customTeamId[] of the league, in an order that doesn't depend on random IDs: another order
   * gives another schedule.
   */
  teamIds: string[];
  /** The same teams by division, when rivals meet more often. Without it everyone meets equally. */
  divisions?: string[][];
  gamesPerTeam: number;
  seriesLength: number;
  seasonId: string;
  /**
   * Maps customTeamId → seasonTeamId for the FK fields on SeasonGameRecord.
   * Every teamId in `teamIds` must have an entry here.
   */
  seasonTeamIdByCustomTeamId: Record<string, string>;
  /** Makes the permanent ID of each scheduled game. */
  newGameId: () => string;
}

export interface GenerateScheduleResult {
  games: Omit<SeasonGameRecord, "claimedBy">[];
}

/** Rounds in which everyone meets everyone equally often, and how many of them make one pass. */
function roundRobin(
  ordered: string[],
  { rulesetVersion, gamesPerTeam, seriesLength }: GenerateScheduleInput,
  random: () => number,
): { rounds: ScheduleRound[]; roundsPerPass: number } {
  const n = ordered.length;
  // Each team plays against every other team.
  const opponents = n - 1;

  // seriesPerPair: how many times each pair meets.
  // Must be a positive integer — validate and throw early.
  if (gamesPerTeam % (opponents * seriesLength) !== 0) {
    throw new Error(
      `[generateSchedule] gamesPerTeam=${gamesPerTeam} is not evenly divisible by ` +
        `(opponents=${opponents} × seriesLength=${seriesLength}). ` +
        `Choose a gamesPerTeam that satisfies: gamesPerTeam % ${opponents * seriesLength} === 0`,
    );
  }

  const seriesPerPair = gamesPerTeam / (opponents * seriesLength);
  const makeRounds = rulesetVersion >= EVEN_HOME_GAMES_RULESET ? evenHomeRounds : coinFlipRounds;
  const rounds = makeRounds(ordered, seriesPerPair, random);
  return { rounds, roundsPerPass: rounds.length / seriesPerPair };
}

/** Rounds in which the rivals of a division meet more often. They count as one pass. */
function byDivision(
  ordered: string[],
  divisions: string[][],
  { gamesPerTeam, seriesLength }: GenerateScheduleInput,
  random: () => number,
): { rounds: ScheduleRound[]; roundsPerPass: number } {
  if (divisions.flat().sort().join() !== [...ordered].sort().join()) {
    throw new Error("[generateSchedule] The divisions must hold every team of the league once");
  }
  const rounds = divisionRounds(
    divisions.map((ids) => ordered.filter((id) => ids.includes(id))),
    random,
  );
  if (rounds.length * seriesLength !== gamesPerTeam) {
    throw new Error(
      `[generateSchedule] Two divisions play ${rounds.length} series each, which is not ` +
        `gamesPerTeam=${gamesPerTeam} in series of ${seriesLength}`,
    );
  }
  return { rounds, roundsPerPass: rounds.length };
}

/**
 * Generates a balanced round-robin schedule with no-double-booking guarantee.
 *
 * Uses the Berger circle method so each team plays at most once per game day.
 * Game days are assigned as: roundIndex * seriesLength + gameInSeries.
 *
 * Throws if:
 *   - `teamIds` has fewer than 2 entries
 *   - `gamesPerTeam` is not achievable with the given team count, divisions and seriesLength
 *   - `divisions` does not hold exactly the teams of `teamIds`
 *   - any teamId is missing from `seasonTeamIdByCustomTeamId`
 */
export function generateSchedule(input: GenerateScheduleInput): GenerateScheduleResult {
  const {
    masterSeed,
    leagueIndex,
    rulesetVersion,
    teamIds,
    divisions,
    seriesLength,
    seasonId,
    seasonTeamIdByCustomTeamId,
    newGameId,
  } = input;

  if (teamIds.length < 2) {
    throw new Error(`[generateSchedule] Need at least 2 teams; got ${teamIds.length}`);
  }

  const isRepeatable = rulesetVersion >= REPEATABLE_SEASON_RULESET;
  // PRNG call order must be deterministic (binding contract).
  const ordered = isRepeatable ? teamIds : [...teamIds].sort();

  // Validate every team has a seasonTeamId mapping.
  for (const tid of ordered) {
    if (!seasonTeamIdByCustomTeamId[tid]) {
      throw new Error(
        `[generateSchedule] customTeamId "${tid}" has no entry in seasonTeamIdByCustomTeamId`,
      );
    }
  }

  // Build sub-PRNG for schedule generation (isolated — does not touch global PRNG).
  const schedSeedHex = fnv1a(`${masterSeed}:schedule${leagueIndex > 0 ? `:${leagueIndex}` : ""}`);
  const schedSeedUint32 = parseInt(schedSeedHex, 16) >>> 0;
  const schedRng = seededRandom(schedSeedUint32);

  const { rounds, roundsPerPass } = divisions
    ? byDivision(ordered, divisions, input, schedRng)
    : roundRobin(ordered, input, schedRng);

  const games: Omit<SeasonGameRecord, "claimedBy">[] = [];

  rounds.forEach((round, seasonRoundIdx) => {
    const pass = Math.floor(seasonRoundIdx / roundsPerPass);
    const roundInPass = seasonRoundIdx % roundsPerPass;

    for (const [matchup, { home, away }] of round.entries()) {
      const [first, second] = home < away ? [home, away] : [away, home];
      const seriesId = isRepeatable
        ? `${seasonId}:${leagueIndex}:r${seasonRoundIdx}m${matchup}`
        : `${seasonId}:${first}:${second}:p${pass}r${roundInPass}`;

      for (let g = 0; g < seriesLength; g++) {
        games.push({
          id: newGameId(),
          seasonId,
          // Each round occupies seriesLength consecutive days.
          gameDay: seasonRoundIdx * seriesLength + g,
          homeSeasonTeamId: seasonTeamIdByCustomTeamId[home],
          awaySeasonTeamId: seasonTeamIdByCustomTeamId[away],
          seriesId,
          status: "scheduled",
          boxscore: null,
          derivedSeed: isRepeatable
            ? scheduledGameSeed(
                { league: leagueIndex, round: seasonRoundIdx, matchup, gameInSeries: g },
                masterSeed,
              )
            : deriveScheduledGameSeed({
                seasonId,
                seasonRoundIdx,
                gameInSeriesIdx: g,
                homeCustomTeamId: home,
                awayCustomTeamId: away,
              }),
          completedAt: null,
        });
      }
    }
  });

  return { games };
}
