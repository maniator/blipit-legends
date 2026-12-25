# Seasons

> Part of [`@blipit/league`](../README.md). The code is in `src/seasons/`.

A season has teams, a list of scheduled games, and the rest of each pitcher. What it looks like right now is always worked out from its games: `deriveSeasonValues` gives the standings, the pitchers' rest, and the next day to play. Working them out twice does no harm.

## Sizes

`SEASON_FORMATS` (`presets.ts`) lists the seasons a player can start: how many teams, how many games for each, and how many in a row against the same opponent. Every team plays every day.

## The schedule

`generateSchedule` makes every game of the regular season at once, from a seed.

- **Without divisions** everyone meets everyone equally often. The number of games must divide evenly by the opponents and the series length, or it throws.
- **Home games are even.** `meetOnce` seats the teams in a circle where one keeps its seat and the others move on by one each round. A team is home and away in turn, and pairs that meet again swap. Nobody hosts more than one series more or less than they visit.
- **With two divisions of four** (`divisionRounds.ts`) a team meets each rival of its division four times and each other team of the league twice, half of them at home. The order is shuffled until nobody has more than two series in a row at home or away, or meets the same team twice running. The second half repeats the first with homes swapped.

### One seed for the whole season

Only a season's `masterSeed` is drawn at random. Everything else that is left to chance follows from it, so the same seed with the same teams gives the same season, playoffs included, on any device and in any order of play (`seasonSeed.ts`):

- **Each game's `derivedSeed`** is a hash of the master seed and the game's place: league, round, series and game for the regular season, round and game number for the playoffs. Nothing is counted and nothing is drawn later, so adding, leaving out or reordering games changes no other game. The two teams aren't part of it: a playoff game has its seed before anyone knows who will play it.
- **Umpires** go by `seasonKeyOf`.
- **The last tie-break** goes by the random IDs of the season's teams. `dealSeasonTeamIds` hands those out in an order that the seed draws.
- **IDs never decide anything.** They are random, so the schedule takes the teams in the order it is given and doesn't sort them.

What a manager decides in a game changes that game and what follows from it: the rest of both teams' pitchers, the standings, and who meets whom in the playoffs. No other game gets another seed. `src/test/seasons` in the app plays whole seasons to check all of this.

Seasons from before version 6 go by their random season ID and the teams instead (`scheduledGameSeed.ts`), and finish that way.

A game's seed is stored with it and never worked out again. `scheduledTimeOfDay` works out from it whether the game is played by day, at sunset or at night. That isn't stored, so changing the rule changes the games of every league.

## Standings and ties

`deriveStandings` sorts by the share of games won, with a tie counting as half. Equal teams are put in order by `tieBreaks.ts`:

1. **Head to head:** the share of games won against the other tied teams.
2. **Run differential** over the season.
3. **A coin flip** that always lands the same way: the order of the season teams' IDs, which the season's seed deals out.

All tied teams are compared together. When a step leaves only some of them, those start again from step 1. Once first place is settled, the rest start over too. `wonTieBy` says which step decided, and `titleRace` explains how the champion got there.

## Divisions

`drawDivisions` splits the teams into two leagues of two divisions, by the seed. A `DivisionSetup` holds what the player changed: the order of the teams, by their place in the season's list, and the names. An order that doesn't hold every team once throws, and `sharedNameReason` says which name is used twice. The ids, such as `league_east_north`, never change, so show the names from the season. The divisions are kept in the season's `featureFlags`, where `divisionsOf` finds them. Each league has a schedule of its own. `deriveDivisionStandings` makes one table for each division: every game counts for the record, but ties are settled only among the teams of the division. In the playoffs of a league, the division winners come first.

## Playoffs

`playoffFormatFor` decides when a season is made how it ends, and stores it as `playoffFormat`. Seasons without one go to the best record. The formats are lists of series in `playoffs.ts`:

| Format      | Who plays                                               | Best of |
| ----------- | ------------------------------------------------------- | ------- |
| Final       | First and second place, one league of 4 teams or more   | 3       |
| Four teams  | First v fourth, second v third, one league of 8 or more | 3, 5    |
| Two leagues | The same inside each league, then the two champions     | 3, 5, 7 |

- `playoffPlaces` puts the teams of each league in order. With divisions, their winners come first, even if another team won more games.
- `playoffGamesToAdd` adds the games that are certain to be played, and another one whenever they didn't settle a series. A round starts only when every series of the round before is over. Nobody is reseeded.
- The higher place hosts games 1 and 3 of three, 1, 2 and 5 of five, and 1, 2, 6 and 7 of seven. Between the champions of two leagues, that is the better record.
- They are ordinary season games with IDs of their own (`<season>:<round>:<number>`), so everything that plays or shows a league game works for them. `isPlayoffGame` tells them apart.
- They never count in the standings.
- Pitchers of a team that finishes a series early rest on its days off.
- `finalMvp` (in `src/stats`) picks the most valuable player of the final from the winning team.

`isSeasonOver` and `pickChampion` work for every kind of season.

## Pitchers' rest

After each game, `computePitcherFatigueUpdates` works out how rested every pitcher of both teams is, from 0 to 1.

- Pitching sets the days of rest back to 0. Each game without pitching adds one, and the rest comes back along a curve: about four days for a starter, three for a reliever.
- A reliever who pitches again without a day off drops to a low floor.
- `resolveRole` says who takes turns starting: every pitcher marked as a starter. Where that is fewer than five, those marked as both fill it up, then the others, in roster order. A staff of fewer than seven keeps two for relief, as long as two take turns. Everybody else counts as a reliever.

`selectPitchers` picks who pitches next: the rested starter with the fewest starts, then by roster order. If no starter is rested enough, the most rested one goes. It also names the most rested reliever, or none.

The curves and limits are in `pitcherFatigueConstants.ts`.

## One season after another

Seasons of the same league share a line (`seasonLine.ts`): the ID of the first season, and a number. `nextInLine` says which finished season comes before the next one. An abandoned season doesn't use up its number, and `isRestart` says that the next one takes the number of such a season. `withRemappedLine` keeps the line together when a copy is imported under new IDs.

## One league per team at a time

Several seasons can be active at once, but a team plays in only one of them. `seasonByPlayingTeam` (`playingTeams.ts`) maps each team that is taken to the active season it plays in. A team is free again once that season is complete or abandoned.

## A team's games

`teamGames` lists every game of one team across all seasons, each once, and says what it was for: a season, its playoffs, or an exhibition. League games come from the schedule, so forfeits count, though they have no stat lines. Three things need care:

- Before 2026-12-22 a watched league game was saved under an ID of its own. It is matched to the schedule by its seed and score.
- A season that was imported twice is there twice. Its copy only adds games that the original doesn't have. Two seasons from the same seed have the same games too, but both count.
- A league game whose season isn't stored any more keeps its kind, without a season. One that was watched before 2026-12-22 can't be told from an exhibition then.

## Looking back

`bestGames` picks the biggest comeback, the longest game, the biggest win, and the game with the most runs. No game is picked twice, and games without a score by innings are left out.

## The ruleset version

Every season stores the `rulesetVersion` it started with, and functions that depend on it take it as an argument.

Version 5 estimates weight from height and body shape at enrollment. Version 4 retains its original
height-based estimate or stored weight; earlier versions do not apply measurement effects.

| Version | What changed                                                                          |
| ------- | ------------------------------------------------------------------------------------- |
| 1       | A coin flip for each series decided who was home. Ties went to run differential first |
| 2       | Home games are even                                                                   |
| 3       | Ties go to the games between the teams first                                          |
| 4       | Player height and weight affect gameplay                                              |
| 5       | Height and body shape determine estimated weight                                      |
| 6       | One seed decides the whole season, playoffs included, and random IDs decide nothing   |

To change a rule that affects results: raise `CURRENT_RULESET_VERSION`, give the change a named constant next to the others in `rulesetVersion.ts`, and choose the old or new way by the version passed in. A season must play on by the rules it began with.
