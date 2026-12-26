# Baseball

Known, intended differences from the real rules are in `docs/agent/baseball-rules-delta.md`. Check there before calling something wrong. A listed difference is still a finding when a fan would notice it.

## Impossible states: always Blocking

- More than three outs, a batter out of order, two runners on a base, a runner passing another.
- Runs that do not match runners who crossed the plate. Innings that do not add up to the total.
- The bottom of the ninth played by a home team already ahead. A walk-off that goes on, or stops before the winning run. A walk-off homer counts every run; any other walk-off hit counts only the runs needed to win.
- A replaced player who bats, pitches or fields again.
- The batting stats, scoreboard, play-by-play and 3D picture telling different stories.

## Does it read like a real game?

Read `log.txt` from the first pitch to the last. Would a beat writer believe it?

The log of the regular game names no batters. Check order, positions and substitutions in the batting stats and screenshots, or list them under "Not judged". Add up both teams' batting stats after the last out: hits and strikeouts match the log, and replaced players keep their line. Walks, sacrifice bunts and sacrifice flies are not at-bats.

- Pitchers tire and are replaced at sensible times: starters usually go five or six innings and 80 to 100 pitches, then relievers. Closers close. Was the manager ever asked about a tired pitcher?
- Bunts, steals and intentional walks come when a manager would think of them. Read moves together: nobody sends up a pinch hitter to bunt, or burns the bench on worse matchups.
- Ground-ball double plays need a runner on first and fewer than two outs. Sacrifice flies score from third.
- Line-ups make sense: catchers catch, the middle of the order hits for power.

## Numbers

One game proves little about runs, homers or walks. Pitches add up faster, so count them in the log. From general knowledge, in the majors about a third of the pitches a batter takes are called strikes, about a quarter of strikeouts are looking, and a plate appearance lasts just under four pitches. Report a gap of half again or more, and confirm it over more games.

For a change to engine-package odds, run its documented rate and major-league checks on the target branch and the review branch:

```bash
ENGINE_GAMES=1500 yarn workspace @blipit/engine test
ENGINE_GAMES=1600 yarn test src/features/gameplay/engineAdapter/majors.test.ts
```

`src/test/calibration/customTeamMetrics.test.ts` measures the earlier engine; use it only when the change affects that compatibility path. Confirm the tested commit's package layout and test commands, especially when reviewing a workspace move such as #536.

Major League figures for 2026, worked out from StatMuse league totals about 70% through the season. Refresh them when they matter to a decision.

| Per plate appearance unless noted | Majors  |
| --------------------------------- | ------- |
| Runs per game, both teams         | about 9 |
| Strikeouts                        | 22%     |
| Walks                             | 9%      |
| Home runs                         | 3%      |
| Batting average (per at-bat)      | .244    |

Earlier measurements of this simulator are in `.github/docs/qa-run-scoring-baseline.md` and `.github/docs/qa-walk-rate-and-pitching-baseline.md`. A gap that is already there on the merge target is a follow-up.

## Same seed, same game

Play one seed on both branches with the same teams, rules, and manager answers. (With `--manage`, the countdown sometimes answers first and the games part ways.) If the logs differ, the change altered the game. That is Blocking unless the pull request says it means to. Engine-package draws are purpose-keyed; the earlier engine's random stream is sequential, so first confirm which path the tested commit uses.
