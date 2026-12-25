# `@blipit/league`

The rules between games: teams, stats, and seasons. It makes and checks teams, adds up stat lines, draws up a schedule, ranks the standings, and rests the pitchers. The app uses it today.

- [Seasons](docs/seasons.md): schedule, standings and ties, divisions, the playoffs, pitchers' rest, and the ruleset version
- [Teams and stats](docs/teams-and-stats.md): generated teams, stat limits, fingerprints, shirt numbers, looks, saves and holds, leaders

Playing a game is not its job. That is [`@blipit/engine`](../engine/README.md) or the engine in `src/features/gameplay/context/`. The reasons behind these rules, and what is planned, are in the [requirements](../../_bmad-output/planning-artifacts/league-module/prd.md). The [architecture page](../../docs/architecture.md#packages) shows where the package sits.

## What it must not do

ESLint checks these rules (`eslint.config.mjs`):

- **Import nothing from outside `packages/league/src`.** No app code, no database, no library.
- **Use no page, storage, clock, or network.** Times, new IDs, and random seeds are handed in: `newGameId`, `newSeed`, `newPlayerId`, `idFactory`.
- **Never call `Math.random()`.** `seededRandom(seed)` in `src/base` gives the same numbers for the same seed.
- **Keep the folders in order.** `seasons` may use `stats` and `teams`, `stats` may use `teams`, and `teams` uses neither. All of them may use `base`.

Functions take records and return new values. Reading and writing them is up to the app: `src/features/league/storage/` for seasons, and `src/features/customTeams/storage/` for teams.

## How to use it

```ts
import {
  autogenVersionFor,
  CURRENT_RULESET_VERSION,
  deriveStandings,
  FULL_ROSTER,
  generateLeagueTeams,
  generateSchedule,
  type SeasonGameRecord,
} from "@blipit/league";

const teams = generateLeagueTeams({
  count: 8,
  theme: "classic",
  parity: "balanced",
  masterSeed: "spring",
  autogenSubSeed: "1",
  version: autogenVersionFor(8),
  rosterMinimums: FULL_ROSTER,
});
const teamIds = teams.map(({ id }) => id);

let made = 0;
const { games } = generateSchedule({
  masterSeed: "spring",
  rulesetVersion: CURRENT_RULESET_VERSION,
  teamIds,
  gamesPerTeam: 14,
  seriesLength: 2,
  seasonId: "season-1",
  // A team has another ID within each season. Here they are the same.
  seasonTeamIdByCustomTeamId: Object.fromEntries(teamIds.map((id) => [id, id])),
  newGameId: () => `game-${++made}`,
  // The app draws a random one for each game.
  newSeed: () => `seed${made}`,
});

// Say that the home team won the first game.
const [first] = games;
const played: SeasonGameRecord[] = [
  { ...first, status: "completed", boxscore: { homeScore: 4, awayScore: 2 } },
];
const [leader] = deriveStandings(played, teamIds, CURRENT_RULESET_VERSION);
console.log(leader.seasonTeamId === first.homeSeasonTeamId, leader.wins); // true 1
```

The package has one entrance. Everything it offers is listed in `src/seasons/index.ts`, `src/stats/index.ts`, and `src/teams/index.ts`, plus the hash `fnv1a`. The app gets `fnv1a` from `@storage/hash`, which passes it on.

Some files in `src/` of the app only pass names from here on, for old import paths. New code imports from `@blipit/league`.

## Before you change a rule

People have seasons and teams saved on their devices, and those must keep their meaning.

- **A season keeps the rules it started with.** If a change would alter a season's results, raise `CURRENT_RULESET_VERSION` and keep the old way for lower numbers. See [the ruleset version](docs/seasons.md#the-ruleset-version).
- **The same seed gives the same teams.** Adding a name to a list, or one more random number, changes what a seed gives. See [generated teams](docs/teams-and-stats.md#generated-teams).
- **Stored text is compared later.** `fnv1a`, the fingerprints, and the IDs of playoff games must not change their form.
- **The records in `src/seasons/types.ts`, `src/stats/types.ts`, and `src/teams/types.ts` describe the database.** A new field may need a new schema version: see the [persistence page](../../docs/rxdb-persistence.md).

## Tests

```bash
yarn workspace @blipit/league test                     # tests and coverage limits
yarn workspace @blipit/league typecheck
yarn workspace @blipit/league run -T vitest run src/seasons   # some of them, without coverage
yarn packages:check                                    # every package; CI runs those a change affects
```

`src/testing/teams.ts` has `makePlayer` and `makeTeam` for the package's own tests. Tests that check recorded leagues from start to finish, through the app and its database, are in `src/test/safetyNet/`.
