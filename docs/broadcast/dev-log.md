# 3D Broadcast — Development Log

Newest first. Records what was done, by which agents and skills, and what was actually tested.

## 2026-12-22 — Slides and dives that fit the play

- Runners now have four ways into a bag: feet first and staying down until the call, a pop-up slide, a hook slide away from the tag, and a headfirst dive. Before this every slide was the same feet-first one.
- The play decides which are possible: no diving into a double play, a dive or a hook against a tag on a steal, anything on a safe trip with a throw coming, and no pop-up at home. Within that, stable text about the runner and the play picks one (`chooseSlide` in `timeline/baserunning.ts`), never the game's random numbers. The runner reaches the bag at the same moment as before.
- On a steal the tag goes on whatever reaches for the bag, a hand or a foot, for left-handers too.
- The hook is only used by right-handers: a left-hander's movements are mirrored, which would take them into the tag.
- Fixed with it: both legs up in a V on the feet-first slide, and knees up to 6 cm under the dirt in the dive.
- The game has no pickoff throws, so there is no dive back to the bag.
- No download added.

## 2026-12-22 — Smoother running, arms and substitutes

- Jog and run come from recorded people. Runs push off from where the feet stand, and a foot comes down on every bag.
- Arms swing from the shoulder between movements instead of moving in a straight line through the chest.
- Hips come down for a push-off gradually. They used to drop for a single frame at each stride, which looked choppy.
- People lean by the way they travel, never by the way they face.
- Pinch hitters stroll out of the dugout on their own side of the bat and take a practice swing.

## 2026-12-22 — More TV graphics

- Opening title with the starting pitchers, both lineups, the line score at every break, "Due up", and career numbers on a hitter's first trip (and beside a new pitcher on wide screens).
- They run through the existing queue (`components/graphics/`), in the same corner, 66 px tall at most. The opening shows only before the first pitch. At a break "Due up" stands in for the matchup card.
- Boards and career numbers make way for a manager decision and carry on after it. A shift or substitution during the opening or a break is shown first, then the boards it interrupted, with the new player in them. Brisk drops the first hitter's career card from the opening, because the first pitch comes sooner; Fast keeps only the title and the line score.
- Career numbers come from finished games on this device, without the current one. Averages need the career page's minimums, 20 at-bats or 10 innings.
- No download added. Nothing animates opacity or transform.
- Reviewed with the BMAD code review (three independent reviewers) and a game review as designer, player and QA. The points above about manager moves came from it, as did "Mid 3" in the line score, wider columns for extra innings and as much of the first name as tells two namesakes apart. A second game review, by the game review skill, found lineups cut off on upright tablets; positions now show on wide screens only, so names fit. Left for later: starters' ERA on phones, the dugout shot matching the lineup shown, and Skip clearing the opening without the first pitch.

## 2026-12-21 — Review findings and lighter ballpark

- Long hits cut to the outfielder; the lens no longer snaps; walks reach first at Fast; fielders follow the ball and stand down.
- Announcer worker code added to the offline list, so downloaded voices run without a network.
- Merged the three engine fixes from master (PRs 292, 295, 296), Motion's single stride (PR 298), regression tests (PR 301) and the smaller ballpark with photographed skies (PR 303).
- Rule from the owner: engine fixes go to master in their own reviewed PRs first.
- Tested: see the PR description for the latest counts. Real phone speed is still unmeasured.

## 2026-12-21 — Foundation

- Studied the reducer chain, autoplay scheduler, save sync, Manager Mode and audio.
- Added typed play events with property tests over 12 complete seeded games.
- Fixed the field geometry, motion and play-script contracts that every workstream builds on.
- Environment limits: no GPU, so frame rates measured here are software-rendered and are not evidence of real performance. No physical phones.
