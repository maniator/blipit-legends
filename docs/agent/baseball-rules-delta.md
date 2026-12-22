# Baseball Rules Delta — MLB vs Ballgame Simulator

This document is the authoritative record of every place where Ballgame's simulator behavior intentionally or necessarily differs from MLB Official Baseball Rules. It also documents rules that are fully implemented for completeness.

The PM Agent must consult this document for every baseball-rule question. Responses must always present two columns: **Official MLB** and **Ballgame implementation**, citing the source file and line range.

---

## How to read this table

- **✅ Matches MLB** — the rule is implemented faithfully.
- **⚠️ Delta** — the simulator diverges from official rules; the deviation is intentional or inherent to the sim format.
- **🚫 Not implemented** — the rule has no equivalent in the simulator.

---

## Core game flow

### Innings and outs

| Rule area               | Official MLB                              | Ballgame implementation                                                                                              | Status         | Source                                                 |
| ----------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------ |
| Game length             | 9 innings standard; extras until a winner | 9 innings standard; extra innings continue via `nextHalfInning`, and no maximum inning cap is indicated in that flow | ✅ Matches MLB | `src/features/gameplay/context/gameOver.ts:5-15,53-75` |
| Outs per half-inning    | 3 outs                                    | 3 outs (`newOuts === 3` triggers half-inning transition)                                                             | ✅ Matches MLB | `src/features/gameplay/context/playerOut.ts:109`       |
| Batting order           | 9 batters, sequential, wraps              | 9-slot fixed lineup, `nextBatter` wraps at index 9                                                                   | ✅ Matches MLB | `src/features/gameplay/context/playerOut.ts:32-35`     |
| Half-inning state reset | Bases cleared, count reset                | `baseLayout`, `outs`, `strikes`, `balls`, `pendingDecision`, `hitType` all reset in `nextHalfInning`                 | ✅ Matches MLB | `src/features/gameplay/context/gameOver.ts:17-32`      |

### Ball-strike count

| Rule area                  | Official MLB                                   | Ballgame implementation                                                                                                                                                                                                        | Status                      | Source                                                |
| -------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- | ----------------------------------------------------- |
| Strike count limit         | 3 strikes = strikeout                          | `newStrikes === 3` in `playerStrike` records the K                                                                                                                                                                             | ✅ Matches MLB              | `playerActions.ts:33`                                 |
| Ball count limit           | 4 balls = walk                                 | `newBalls === 4` in `playerBall` triggers `hitBall(Hit.Walk, …)`                                                                                                                                                               | ✅ Matches MLB              | `playerActions.ts:82-84`                              |
| Foul ball with 2 strikes   | Does not advance to third strike (except bunt) | In `handleSimAction`, the `foul` branch guards the rule: when `strikes < 2` it calls `playerStrike`; at 2 strikes it increments pitch count and leaves the count unchanged. `playerStrike` itself is not the protection point. | ✅ Matches MLB              | `src/features/gameplay/context/handlers/sim.ts:46-60` |
| Count as manager-mode hint | N/A (no manager mode in real baseball)         | `count30` and `count02` are offered as `DecisionType` hints to guide the manager                                                                                                                                               | ⚠️ Delta (sim-only feature) | `decisionTypes.ts:6-7`                                |

### Walk (base on balls)

| Rule area                               | Official MLB                                                           | Ballgame implementation                                                                                                                                                                                                                              | Status                              | Source                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------- |
| Walk advancement                        | Force advancement only — non-forced runners do not move                | Walk handled via `advanceRunners(Hit.Walk, …)`: runners advance only if forced by the batter taking 1st                                                                                                                                              | ✅ Matches MLB                      | `advanceRunners.ts:69-104`                                                |
| Intentional walk (IBB) — pitch sequence | 4 intentional pitches thrown; manager signals umpire (rule 5.05(b)(2)) | Single pitch event: in the `case "intentional_walk"` branch, `incrementPitchCount` fires once, then `hitBall(Hit.Walk, …)` — no 4-pitch sequence                                                                                                     | ⚠️ Delta                            | `playerOut.ts:14`; `src/features/gameplay/context/handlers/sim.ts:94-103` |
| IBB availability                        | Manager may issue IBB at any time                                      | Fielding team only (prompt when managed, automatic when AI) when: inning ≥ 7, 2 outs, score diff ≤ 2, 1st base empty, runner on 2nd or 3rd, AND defense is not trailing by 2+ (issuing a free baserunner while already trailing stacks bad outcomes) | ⚠️ Delta (constrained availability) | `fieldingDecision.ts` `detectFieldingDecision`                            |

---

## Umpires

| Rule area   | Official MLB                                                | Ballgame implementation                                                                                                             | Status         | Source                                           |
| ----------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------ |
| Crew        | Four umpires; the plate umpire calls balls and strikes      | Four named umpires per game, stored in `State.umpires`. Simulated season games get none until the headless sim runs the real engine | ⚠️ Delta       | `src/features/gameplay/umpires/`                 |
| Rotation    | A crew stays for a series; first base takes the plate next  | Same in seasons. Exhibition games pick a crew from the seed                                                                         | ✅ Matches MLB | `src/features/gameplay/umpires/assignUmpires.ts` |
| Zone habits | Umpires with wide or tight zones shift strikeouts and walks | Every call is correct for now. `missRate` and `zone` are stored for umpire challenges and affect nothing yet                        | ⚠️ Delta       | `src/features/gameplay/umpires/types.ts`         |

---

## Balls in play

`handleBallInPlay` takes one number from the game's random sequence. The model in `src/features/gameplay/context/ballInPlay/` turns it into a launch, a flight, a fielder's chase, throws and runners, and `applyPlay` in `hitBall.ts` writes the result into the game. Nothing picks "single" or "out" in advance.

### Where the ball goes

| Rule area          | Official MLB / real baseball                  | Ballgame implementation                                                                                                                                               | Status                          | Source                 |
| ------------------ | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------- |
| Launch             | Every ball has its own speed, angle and spray | Drawn from the contact type, then moved by power, velocity, side, strategy, and pitch type. The model also takes a pitch location, but the game does not pass one yet | ✅ Modeled                      | `ballInPlay/launch.ts` |
| Flight             | Gravity, drag, lift, wind, air density        | Simulated in 0.01 s steps. The wind and temperature come from the game's seed                                                                                         | ✅ Modeled                      | `ballInPlay/flight.ts` |
| Park               | Parks differ                                  | One park: 330 ft at the lines, 400 ft to center, 8.5 ft wall                                                                                                          | ⚠️ Delta (one park)             | `ballInPlay/field.ts`  |
| Ground-rule double | Ball bounces over the fence                   | 8% of balls nobody picks up before the warning track. Every runner gets two bases                                                                                     | ⚠️ Delta (chance, not a bounce) | `resolveBallInPlay.ts` |
| Foul pop-ups       | Can be caught for an out                      | A ball in play is always fair. Fouls are only strikes                                                                                                                 | ⚠️ Delta                        | `ballInPlay/launch.ts` |

### Fielding and errors

| Rule area          | Official MLB                                         | Ballgame implementation                                                                                                                                                                                                                                   | Status                       | Source                     |
| ------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------- |
| Who fields it      | Whoever gets there                                   | Nine fielders start from real spots. First step (glove) and running speed decide who arrives, and when                                                                                                                                                    | ✅ Modeled                   | `defense.ts`, `pursuit.ts` |
| Dives and leaps    | Player's choice                                      | Tried when a standing catch is out of reach. Outfielders are careful with runners on. A missed dive lets the ball roll                                                                                                                                    | ✅ Modeled                   | `policy.ts`, `pursuit.ts`  |
| Errors (Rule 9.12) | Charged when ordinary effort would have made the out | Bobbles, wild throws, drops and outfield misplays. A bobble needs a routine play; a missed dive is a hit                                                                                                                                                  | ✅ Matches MLB               | `resolveBallInPlay.ts`     |
| Error stats        | At-bat, no hit                                       | `outLog` entry with `reachedOnError`; `errorLog` feeds the scoreboard's E column                                                                                                                                                                          | ✅ Matches MLB               | `playerOut.ts`             |
| Earned runs (9.16) | Replay the inning without its errors                 | A batter who reached on an error never scores an earned run, and nothing is earned from the out that should have ended the inning. The extra-inning runner is unearned. Runs count against the pitcher on the mound, also for runners a reliever inherits | ⚠️ Delta (simplified replay) | `earnedRuns.ts`            |
| Fielding rating    | None in the rules                                    | 0 to 100, set in the team editor. Until then it is estimated from the player's ID. For hitters, 2 points use 1 of the 180-point cap                                                                                                                       | Sim-only                     | `shared/utils/fielding.ts` |

### Runners

| Rule area        | Official MLB                        | Ballgame implementation                                                                            | Status                         | Source                         |
| ---------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------ |
| Extra bases      | Runners and coaches judge the throw | Each runner takes a base when their own speed beats the throw by a margin that depends on strategy | ✅ Modeled                     | `runners.ts`, `policy.ts`      |
| Out on the bases | Runners are thrown out advancing    | Runners never try a base they would not reach                                                      | ⚠️ Delta (not modeled on hits) | `runners.ts`                   |
| Walks and bunts  |                                     | Still use the older dice rules. A bunt has no location, no fielder and no errors                   | See `advanceRunners.ts`        | `hitBall.ts`, `buntAttempt.ts` |

### Double play

| Rule area        | Official MLB                       | Ballgame implementation                                                                         | Status         | Source                 |
| ---------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------- | -------------- | ---------------------- |
| When it is tried | Force at a base, fewer than 2 outs | Same. The throw, the pivot and the relay race the batter                                        | ✅ Modeled     | `groundPlay.ts`        |
| Fielder's choice | Lead runner out, batter safe       | When the force is there and the relay is not. The batter takes over an unearned runner's status | ✅ Matches MLB | `groundPlay.ts`        |
| RBI (Rule 9.04)  | None on a ground-ball double play  | Same                                                                                            | ✅ Matches MLB | `resolveBallInPlay.ts` |
| Third out        | No run on a force or the batter    | Same                                                                                            | ✅ Matches MLB | `groundPlay.ts`        |

### Sacrifice fly

| Rule area       | Official MLB                              | Ballgame implementation                                   | Status         | Source                 |
| --------------- | ----------------------------------------- | --------------------------------------------------------- | -------------- | ---------------------- |
| Conditions      | Outfield fly, <2 outs, runner on 3rd tags | Same. The runner goes only if their speed beats the throw | ✅ Matches MLB | `resolveBallInPlay.ts` |
| Tag-up from 2nd | Allowed                                   | Same rule, toward third. Nobody tags up from first        | ⚠️ Delta       | `resolveBallInPlay.ts` |
| Stats           | PA, not an AB; RBI                        | `isSacFly: true` in `outLog`                              | ✅ Matches MLB | `playerOut.ts`         |

### Infield fly rule

| Rule area           | Official MLB                                                     | Ballgame implementation                                                                      | Status         | Source                 |
| ------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------- | ---------------------- |
| Pop-up with runners | Force at 3rd, <2 outs, ordinary effort: batter out, runners stay | Called with runners on 1st and 2nd (or loaded), <2 outs, and a routine play for an infielder | ✅ Matches MLB | `resolveBallInPlay.ts` |

---

## Game-end logic

### Bottom-half skip (home team winning)

| Rule area                   | Official MLB                                                                       | Ballgame implementation                                                                              | Status         | Source              |
| --------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| No bottom 9th if home leads | If home team leads after top of 9th (or later), bottom half not played (rule 5.08) | `nextHalfInning`: when `newHalfInning === 1 && newInning >= 9 && home > away`, game ends immediately | ✅ Matches MLB | `gameOver.ts:44-51` |

### Walk-off

| Rule area                  | Official MLB                                                                      | Ballgame implementation                                                                                                                 | Status         | Source                 |
| -------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------- |
| Walk-off condition         | Home team takes the lead in the bottom of the 9th or later; game ends immediately | `checkWalkoff`: fires when `inning >= 9 && atBat === 1 && home > away`                                                                  | ✅ Matches MLB | `gameOver.ts:78-87`    |
| Post-3-out game-over check | After 3 outs in the top of the 9th+, if away leads, check again                   | `playerOut.ts:112-115` calls `checkGameOver(afterHalf, log)` after `nextHalfInning` for top-half → bottom-half transition in inning ≥ 9 | ✅ Matches MLB | `playerOut.ts:112-115` |

### Extra innings — tiebreak runner

| Rule area                    | Official MLB                                                                                     | Ballgame implementation                                                                                                   | Status         | Source              |
| ---------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| Tiebreak runner placement    | Runner placed on 2nd at the start of each half-inning beyond the 9th (permanent rule since 2022) | Runner placed on 2nd; runner ID is the last batter from the previous half-inning's lineup                                 | ✅ Matches MLB | `gameOver.ts:58-74` |
| Runner identity              | MLB: last batter of the previous half-inning (or a sub)                                          | Ballgame: `lineupOrder[newHalfInning][(batterIndex - 1 + lineupSize) % lineupSize]`                                       | ✅ Matches MLB | `gameOver.ts:61-63` |
| Extra-inning game-over check | After 3 outs in the top of an extra inning, if away leads game ends                              | `newHalfInning === 0 && newInning > 9` check in `nextHalfInning` calls `checkGameOver` before placing the tiebreak runner | ✅ Matches MLB | `gameOver.ts:53-56` |

---

## Strategic decisions (Manager Mode)

### Steal

| Rule area                 | Official MLB                                           | Ballgame implementation                                                                                                                                                                                                                           | Status                      | Source                                                                                                                |
| ------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Steal bases available     | Any runner may attempt to steal any unoccupied base    | Only 1st→2nd (base index 0) and 2nd→3rd (base index 1) offered                                                                                                                                                                                    | ⚠️ Delta (no steal of home) | `src/features/gameplay/context/decisionTypes.ts:3-4`; `src/features/gameplay/context/stealAttempt.ts:10`              |
| Steal availability        | Manager's discretion                                   | Manager Mode only; offered when expected success > `stealMinOfferPct` (default 72), <2 outs, destination base empty, AND `decisionValues.stealEnabled` is true (master switch — when false, no steal is ever offered or attempted by either side) | ⚠️ Delta (constrained)      | `src/features/gameplay/context/reducer.ts` `detectDecision`, `src/features/gameplay/context/managerDecisionValues.ts` |
| Steal success probability | Depends on runner speed, catcher arm, pitcher delivery | Base: 70% (1st→2nd), 60% (2nd→3rd); scaled by runner `speedMod` and `stratMod(strategy, "steal")`                                                                                                                                                 | ⚠️ Delta (simplified model) | `src/features/gameplay/context/reducer.ts:40-48`                                                                      |
| Caught stealing           | Runner out; batter remains with the same count         | Runner cleared from base; `playerOut(…, false)` — batter stays up with the same count, lineup does not advance; on the third out the same batter leads off next time with a fresh count                                                           | ✅ Matches MLB              | `stealAttempt.ts:35-54`                                                                                               |

### Bunt

| Rule area                   | Official MLB                                                | Ballgame implementation                                                                                                                                                                                                         | Status                                 | Source                        |
| --------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------- |
| Bunt outcomes               | Sac bunt, bunt single, FC, bunt pop-up, foul-bunt strikeout | 4 mutually exclusive outcomes: single (8%), FC (12%), sac bunt (60%), pop-up (20%); contact strategy shifts single chance to 20%                                                                                                | ⚠️ Delta (no foul-bunt strikeout rule) | `buntAttempt.ts:21-141`       |
| Bunt availability           | Manager may signal bunt at any time                         | Offered in Manager Mode when: inning ≥ 6, <2 outs, runner on 1st or 2nd (1 out requires runner on 2nd), strikes < 2, balls ≤ 1, AND batting team is tied or trailing by ≤ 2 runs (bunting while leading reduces win expectancy) | ⚠️ Delta (constrained availability)    | `reducer.ts` `detectDecision` |
| Sac bunt runner advancement | All runners advance one base; batter out                    | Runner IDs shifted: `oldBase[1]→newBase[2]`, `oldBase[0]→newBase[1]`; batter out                                                                                                                                                | ✅ Matches MLB                         | `buntAttempt.ts:85-128`       |
| FC on bunt                  | Lead runner out; batter safe at 1st                         | Lead runner removed; batter ID placed on 1st; one `playerOut(…, true)` for the lead runner out                                                                                                                                  | ✅ Matches MLB                         | `buntAttempt.ts:27-82`        |

### Pinch hitter

| Rule area                 | Official MLB                                                                                  | Ballgame implementation                                                                                                                                                                                                                                                                                                                                        | Status                              | Source                  |
| ------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------------- |
| Pinch-hitter substitution | Manager may substitute any bench player for any batter at any time                            | Only offered in Manager Mode: inning ≥ 7, <2 outs, runner on 2nd or 3rd, 0-0 count; bench player not already subbed out                                                                                                                                                                                                                                        | ⚠️ Delta (constrained availability) | `reducer.ts:91-100`     |
| Pinch runner              | Manager may replace any runner at any time; the substitute takes the base and the lineup slot | A lineup substitution for a player on base, through the 🔄 Substitution panel. The substitute takes the base in `baseRunnerIds` and a waiting steal gets their odds. The AI never pinch-runs. Exceptions: a batter who reached on a bunt fielder's choice has no identity on base and cannot be replaced, and a pinch runner who never bats gets no stats line | ⚠️ Delta (human manager only)       | `handlers/decisions.ts` |
| Substitution permanence   | Substituted player may not re-enter                                                           | Subbed player tracked in `substitutedOut`; excluded from future pinch-hitter candidate lists                                                                                                                                                                                                                                                                   | ✅ Matches MLB                      | `reducer.ts:102-103`    |
| Candidate ranking         | Manager's choice                                                                              | Candidates sorted by `contactMod * 0.6 + powerMod * 0.4 + matchupDeltaPct` (handedness-aware)                                                                                                                                                                                                                                                                  | ⚠️ Delta (automated ranking)        | `reducer.ts:146-153`    |

### Defensive shift

| Rule area          | Official MLB                                                                    | Ballgame implementation                                                                                                                                  | Status                           | Source                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Shift rule         | Since 2023: two infielders required on each side of 2nd base; no extreme shifts | Ballgame predates the ban; the infielders move toward the batter's pull side. It takes hits away from left-handed batters and not from right-handed ones | ⚠️ Delta (shift ban not modeled) | `ballInPlay/field.ts`                                                                                           |
| Shift availability | N/A (constrained by 2023 rule)                                                  | Manager Mode only; `defensiveShift` flag persists for the half-inning                                                                                    | ⚠️ Delta                         | `gameOver.ts:17-32`; `src/features/gameplay/context/handlers/decisions.ts:49-65` (`case "set_defensive_shift"`) |

### IBB + steal combined decision

| Rule area          | Official MLB                            | Ballgame implementation                                                                                                                     | Status         | Source                  |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------- |
| IBB or steal combo | Not a formal real-world decision prompt | Never offered: the walk belongs to the fielding manager and the steal to the batting manager. The `ibb_or_steal` type remains for old saves | ✅ Matches MLB | `decisionTypes.ts:9-12` |

---

## Pitcher fatigue

| Rule area              | Official MLB                                        | Ballgame implementation                                                                                                           | Status                       | Source                                                  |
| ---------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------- |
| Pitch count tracking   | Official statistic; no mandatory limit              | `pitcherPitchCount[team]` incremented every pitch event including IBB (single event), excluding steal attempts                    | ✅ Matches MLB               | `playerOut.ts:16-29`                                    |
| Batters faced tracking | Official statistic                                  | `pitcherBattersFaced[team]` incremented when batter's plate appearance is complete (`batterCompleted=true`)                       | ✅ Matches MLB               | `playerOut.ts:42-47`                                    |
| Innings pitched        | Every out recorded while the pitcher is in the game | `outsPitched` incremented on every `playerOut` call, including runner outs (caught stealing, lead out of a double play)           | ✅ Matches MLB               | `playerOut.ts`                                          |
| Fatigue effect         | Real baseball: manager discretion for pull          | Fatigue factor computed from pitch count and batters faced; reduces effective `controlMod` (more wild pitches)                    | ⚠️ Delta (no automatic pull) | `playerActions.ts:174-183`                              |
| Pitcher substitution   | Manager pulls pitcher; reliever enters              | Managed via `activePitcherIdx`; auto-switch logic and/or Manager Mode decision (not yet fully exposed as a manager decision type) | ⚠️ Delta (partial)           | `src/features/gameplay/context/gameStateTypes.ts:57-58` |

---

## Features not implemented

These MLB rules have no equivalent in Ballgame. The PM Agent must flag them as out-of-scope unless a task explicitly implements them.

| Rule / Feature              | MLB rule reference | Notes                                        |
| --------------------------- | ------------------ | -------------------------------------------- |
| Balk                        | Rule 5.07(c)       | Not modeled                                  |
| Obstruction / interference  | Rule 6.01          | Not modeled                                  |
| Designated hitter           | Rule 5.11          | Not modeled; all players bat                 |
| Replay / challenge system   | Rule 8.02          | Not modeled                                  |
| Pitch clock                 | Rule 5.07(b)       | Not modeled                                  |
| Hit by pitch                | Rule 5.05(b)(1)    | Not modeled                                  |
| Dropped third strike        | Rule 5.05(a)(2)    | Not modeled                                  |
| Wild pitch / passed ball    | Rule 9.13 / 9.14   | Not modeled as distinct events               |
| Pickoff                     | Rule 5.07          | Not modeled                                  |
| Steal of home               | Rule 5.05(b)       | Not offered; only 1st→2nd and 2nd→3rd steals |
| Shift ban (2023)            | Rule 5.02(c)       | Shift moves three infielders to one side     |
| Extra-inning overtime limit | No MLB limit       | No limit in Ballgame either                  |

---

## The new engine (`packages/engine`), not used by the app yet

Everything above describes today's simulator. The replacement plays the rules below already; when the app switches over, this section replaces the matching rows. Paths are under `packages/engine/src`.

| Rule area                                 | New engine                                                                           | Status                | Source                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------ | --------------------- | -------------------------------------- |
| Forces, tags, time plays                  | Decided from where the ball and the runners are                                      | ✅ Matches MLB        | `referee/play.ts`, `referee/ruling.ts` |
| Tag-ups                                   | A runner who left early must go back, and a run scored before the catch is taken off | ✅ Matches MLB        | `referee/play.ts`                      |
| Infield fly                               | Called at contact, batter out                                                        | ✅ Matches MLB        | `steps/play.ts`                        |
| Dropped third strike                      | The batter may run when first is empty or there are two outs                         | ✅ Matches MLB        | `steps/pitch.ts`                       |
| Wild pitch, passed ball, hit by pitch     | Each is its own event and its own line in the record                                 | ✅ Matches MLB        | `steps/pitch.ts`, `referee/ruling.ts`  |
| Extra innings                             | Runner on second from the 10th, unearned; can be switched off                        | ✅ Matches MLB        | `steps/advance.ts`                     |
| Designated hitter                         | On or off, by the team sheet                                                         | ✅ Matches MLB        | `people/index.ts`                      |
| Rundowns                                  | One simple chase                                                                     | ⚠️ Delta (simplified) | `brains/run.ts`, `brains/field.ts`     |
| Pitchers coming in                        | Only from the bullpen; a position player can't pitch                                 | ⚠️ Delta              | `steps/orders.ts`                      |
| Balk, obstruction, interference, pickoffs | Not modeled                                                                          | 🚫 Not implemented    | n/a                                    |
