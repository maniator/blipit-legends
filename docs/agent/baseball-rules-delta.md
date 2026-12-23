# Baseball Rules Delta — MLB vs Ballgame Simulator

This document is the authoritative record of every place where Ballgame's simulator behavior intentionally or necessarily differs from MLB Official Baseball Rules. It also documents rules that are fully implemented for completeness.

The PM Agent must consult this document for every baseball-rule question. Responses must always present two columns: **Official MLB** and **Ballgame implementation**, citing the source file and line range.

---

## How to read this table

- **✅ Matches MLB** — the rule is implemented faithfully.
- **⚠️ Delta** — the simulator diverges from official rules; the deviation is intentional or inherent to the sim format.
- **🚫 Not implemented** — the rule has no equivalent in the simulator.

---

## Which engine

Every new game is played by `packages/engine`, which this document describes. Paths are under `packages/engine/src` unless they start with `src/`. The old engine in `src/features/gameplay/context/` only finishes games that were begun on it, until it is removed.

## Core game flow

| Rule area           | Official MLB                                                        | Ballgame implementation                                                                   | Status         | Source                                           |
| ------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------ |
| Game length         | 9 innings; extras until a winner                                    | Same, with no limit on extra innings                                                      | ✅ Matches MLB | `referee/rules.ts` `afterPlay`                   |
| Bottom of the ninth | Not played when the home team leads                                 | Same                                                                                      | ✅ Matches MLB | `referee/rules.ts` `afterPlay`                   |
| Walk-off            | The game ends when the home team takes the lead in the 9th or later | Same. A home run counts in full                                                           | ✅ Matches MLB | `referee/play.ts`                                |
| Extra-inning runner | On second from the 10th; the batter who made the last out           | The batter before the one who leads off, unearned. `rules.extraInningRunner` turns it off | ✅ Matches MLB | `steps/advance.ts`                               |
| Batting order       | Nine batters, in order                                              | Same                                                                                      | ✅ Matches MLB | `steps/advance.ts` `finishPlay`                  |
| Designated hitter   | Yes, since 2022 in both leagues                                     | Always, in the app. The engine can also let the pitcher bat                               | ✅ Matches MLB | `people/index.ts`                                |
| Positions           | Nine fielders                                                       | A lineup that doubles a position or misses one is put in order before the game            | ✅ Matches MLB | `src/features/gameplay/engineAdapter/lineups.ts` |

## Pitches and calls

| Rule area                             | Official MLB                                   | Ballgame implementation                                                                                          | Status             | Source                                   |
| ------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------- |
| Balls and strikes                     | Four balls walk, three strikes strike out      | Same                                                                                                             | ✅ Matches MLB     | `referee/rules.ts` `countAfter`          |
| Foul with two strikes                 | The count stays, except on a bunt              | Same                                                                                                             | ✅ Matches MLB     | `referee/rules.ts` `countAfter`          |
| Umpires                               | Umpires miss some calls                        | The plate umpire has a miss rate and a wide, average or tight zone. The seed or the season picks the crew        | ✅ Modeled         | `physics/umpire.ts`                      |
| Dropped third strike                  | The batter may run with first open or two outs | Same                                                                                                             | ✅ Matches MLB     | `referee/rules.ts` `canRunOnStrikeThree` |
| Wild pitch, passed ball, hit by pitch | Runners may advance; the batter takes first    | Each is its own event and its own line in the record                                                             | ✅ Matches MLB     | `steps/pitch.ts`, `referee/ruling.ts`    |
| Intentional walk                      | Signaled at any time, without pitches          | No pitches. Offered from the 7th with one or two outs, first open, a runner on second or third and a close score | ⚠️ Delta           | `brains/manager.ts` `wantsWalkAsked`     |
| Challenges, pitch clock               | Both exist                                     | Neither                                                                                                          | 🚫 Not implemented | n/a                                      |

## Balls in play

The bat decides speed, angle and direction. The ball then flies, and nine fielders and the runners act on what they see. Nothing picks "single" or "out" in advance.

| Rule area                | Official MLB                                    | Ballgame implementation                                                  | Status                | Source                                 |
| ------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------ | --------------------- | -------------------------------------- |
| Flight                   | Gravity, drag, lift, wind and air               | Simulated, with the wind and temperature of the game's seed              | ✅ Modeled            | `physics/ball.ts`                      |
| Park                     | Parks differ                                    | One park                                                                 | ⚠️ Delta              | `physics/field.ts`                     |
| Foul flies               | Can be caught for an out                        | Same                                                                     | ✅ Matches MLB        | `steps/play.ts`                        |
| Forces, tags, time plays | By where the ball and the runners are           | Same                                                                     | ✅ Matches MLB        | `referee/play.ts`, `referee/ruling.ts` |
| Tag-ups                  | Leave after the catch                           | Same. A runner who left early must go back                               | ✅ Matches MLB        | `referee/play.ts`                      |
| Infield fly              | Force at third, under two outs, ordinary effort | Called at contact when the ball comes down within 52 m of the plate      | ✅ Matches MLB        | `referee/rules.ts` `isInfieldFly`      |
| Extra bases              | Runners and coaches judge the throw             | Runners judge it too, and can be thrown out                              | ✅ Modeled            | `brains/run.ts`                        |
| Rundowns                 | Any number of throws                            | One simple chase                                                         | ⚠️ Delta (simplified) | `brains/run.ts`, `brains/field.ts`     |
| Errors and earned runs   | Rules 9.12 and 9.16                             | Same. An outfielder's wild throw after a catch isn't charged as an error | ⚠️ Delta (small)      | `referee/ruling.ts`                    |
| Runs batted in           | Rule 9.04                                       | Same, sacrifice bunts included                                           | ✅ Matches MLB        | `referee/ruling.ts`                    |

## Manager Mode

The computer's managers follow fixed rules and use no luck. The questions below come up only in Manager Mode.

| Rule area        | Official MLB                                     | Ballgame implementation                                                                                                                                      | Status         | Source                                      |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------- |
| Steal            | Any runner, any time                             | Second (with two outs too) and third (under two outs), when the chance beats the Steal offer threshold. The chance comes from the same race that is then run | ⚠️ Delta       | `steps/forecast.ts`, `steps/decide.ts`      |
| Bunt             | Any time                                         | Offered from the 6th when no more than two runs apart, early in the count, with a runner to move over. The bunt is a real ball                               | ⚠️ Delta       | `brains/manager.ts` `wantsBuntAsked`        |
| 3-0 and 0-2      | The manager's sign                               | Take never swings. Protect cuts misses and swings more often                                                                                                 | ⚠️ Delta       | `brains/plate.ts`                           |
| Pinch hitter     | Any time                                         | Asked from the 7th, under two outs, with a runner on second or third and a fresh count. The Substitution panel allows it at any time                         | ⚠️ Delta       | `brains/manager.ts` `wantsPinchHitterAsked` |
| Pinch runner     | Any time                                         | Through the Substitution panel. The computer never uses one                                                                                                  | ⚠️ Delta       | `steps/orders.ts`                           |
| Leaving the game | For good                                         | Same                                                                                                                                                         | ✅ Matches MLB | `steps/orders.ts`                           |
| Pitching change  | Any player; a reliever faces three batters       | Relievers only, and no three-batter rule                                                                                                                     | ⚠️ Delta       | `steps/orders.ts`                           |
| Defensive shift  | Two infielders on each side of second since 2023 | None. Saves and settings that have the old one load without it                                                                                               | ✅ Matches MLB | `save/index.ts`                             |

## Not implemented

| Rule                         | MLB rule reference |
| ---------------------------- | ------------------ |
| Balk                         | Rule 6.02(a)       |
| Obstruction and interference | Rule 6.01          |
| Pickoffs                     | Rule 5.07(d)       |
| Stealing home                | Rule 5.06          |
| Three-batter minimum         | Rule 5.10(g)       |
| Replay and challenges        | n/a                |
| Pitch clock                  | Rule 5.07(c)       |
