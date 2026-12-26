# Teams and stats

> Part of [`@blipit/league`](../README.md). The code is in `src/teams/` and `src/stats/`. `teams` never uses `stats`.

## Checking a roster

`buildRoster` turns whatever comes in, from the editor, an import, or the generator, into a roster that can be stored. It throws with the place of the problem when something is missing.

- Each number is limited to 0 to 100 first, and then the totals are checked (`statCaps.ts`).
- **Hitters:** contact, power, and speed plus half of fielding, up to 180. A hitter whose bat stays within 150 is fine with any glove they came with.
- **Pitchers:** velocity, control, and movement, up to 160.
- Real IDs are kept. A player without one, or with a temporary ID from the editor (`ep_…`), gets a new one from `newPlayerId`.

**Fielding can be missing.** Until someone sets it, `estimatedFielding` works it out from the player's ID. Call `pinFielding` before giving a player another ID, or the glove changes with it.

For hitters, `handedness` is the batting hand; optional `throwingHand` is separately `"L"` or `"R"`. Without a throwing hand, they throw from their batting side; switch hitters default to right. Pitchers use `handedness` for their throwing hand.

## Generated teams

- `generateLeagueTeams` makes all teams of a season from its seed: city, nickname, players, and ratings. `parity` sets how far apart the teams are in strength. `FULL_ROSTER` is a team of 26: nine starters, a bench with a catcher, a shortstop, a center fielder and a first baseman, five starting pitchers and eight relievers.
- `generateDefaultCustomTeamDraft` makes one team of 26 for the editor.
- `missingPlayers` says which players a team needs to get to 26, and `fillRoster` adds them. Everybody who is there keeps their ratings, their place and their id.
- `pickClubColors` gives new teams colors that fit their names and don't look alike.

The same seed gives the same teams, as long as the word lists and the order of the random numbers stay the same. A larger season needs more names, so the lists have versions: pass `version: autogenVersionFor(count)`, or `generateLeagueTeams` uses the oldest one, for eight teams of 20. Raise the version when a seed starts giving other teams. Teams that are already saved don't change, because their players are stored.

Player names come from random numbers of their own (`playerNames.ts`), so a longer list of names changes no city, position, or rating.

## Fingerprints

`fingerprints.ts` makes the short codes that find duplicates on import. `buildTeamFingerprint` covers a team's ID, name, and abbreviation, so a trade doesn't change it. `buildPlayerSig` covers a player's name, role, and stats without fielding, and leaves out the ID. How they are stored is in the [persistence page](../../../docs/rxdb-persistence.md).

They detect damage and duplicates. They are no protection against someone who changes a file on purpose.

## Shirt numbers and coaches

`shirtNumbers` gives everyone on a team a number of their own. Saved numbers come first, and the rest are drawn from the player's ID. If two players were saved with the same number, the earlier in the list keeps it, so put a newcomer last. `shirtNumbersAfterMoves` does the same after a trade or an edit: whoever was there keeps theirs.

`teamStaff` names the manager and coaches from the team's ID. Nothing is stored, so changing the lists of names changes the coaches of existing teams.

## Looks

`playerLooks` says how everyone on a team looks: face (`faces.ts`), height and build (`bodies.ts`), and kit. It is meant to be saved with the player. A saved look never changes, also when ratings, position, or team do. Everyone else gets one that follows from their ID, position, and ratings, with a face that no teammate has while there are any left. After that, relievers share first, so that nobody on the field looks like a teammate.

- `PLAYER_FACES` lists the faces by the names of the models in `@blipit/scene3d`. Those names are saved, so never rename or reuse one. A test in that package checks that both lists agree.
- There are enough for a roster of 26 without twins. Two faces are the same man with another beard (`double`), so a new player never gets one while a teammate has the other.
- `FIRST_FACES` are the twenty from before more were added. Players who were in games before looks were saved were drawn from them. `playerLooks` with `seenBefore`, and 3D for people without a saved look, still use those first (`facesAsBefore`), so nobody looks different.
- `parseLook` reads a saved or imported look. One that is incomplete or has an unknown face counts as none.
- A look can also carry a weight in kilograms. New games estimate weight from height and body shape when the complete look is available; older season snapshots retain their original weight or height-only estimate. The old `heightForGame` field is preserved when read but does not opt a player out of gameplay effects.
- Changing how a look is drawn changes only new players.

## Pitching lines, saves, and holds

`computePitcherGameStats` turns the pitchers' part of a game into one line for each, with saves, holds, and blown saves (`saveHoldBS.ts`). These count only for a reliever who came in with a lead of one to three runs, or a larger one with the tying run on base, at bat, or on deck:

- **Save:** came in from the bullpen, finished a win, and kept the lead. With the tying run that near one out is enough, otherwise it takes three. Three innings earn a save with any lead.
- **Hold:** came in from the bullpen before the last pitcher, got an out, and kept the lead in a win.
- The winning pitcher gets neither, where the caller says who that is.
- **Blown save:** the other team caught up while they were pitching. The log says so (`gaveUpLead`). For games from before it did, giving up as many runs as the lead counts, which is wrong when their own team scored in the meantime. Those logs don't have the runners on base (`runnersOnEntry`) either, so only the lead and the three outs count.

`formatIP`, `computeERA`, and `computeWHIP` do what their names say. The last two give `null` for a pitcher without an out.

## Totals and leaders

- `totalBattingByPlayer` and `totalPitchingByPlayer` add up stat lines, one row for each player.
- `summarizeCareer` gives a team's record, streak, and last ten games. `summarizeGames` does the same for any list of scores.
- `rowsOfSeason` keeps only the lines of a season's finished games, in the order they were scheduled.
- `battingLeaders` and `pitchingLeaders` find the best of a list of totals. The caller says how much a player must have played to lead in average or ERA.
- `seasonLeaders` leads a season, by the major leagues' own minimums: 3.1 trips to the plate, or one inning, for each team game. For lines of several seasons, pass `LONGEST_SEASON`, so that a newcomer can lead too. The team's career page does.
- `cardFact` picks the one sentence on the back of a player's card, or none. The rarest feat comes first, and rates need a finished season with a leader's playing time.
