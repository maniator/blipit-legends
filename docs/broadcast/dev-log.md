# 3D Broadcast — Development Log

Newest first. Records what was done, by which agents and skills, and what was actually tested.

## 2026-12-22 — More TV graphics

- Opening title with the starting pitchers, both lineups, the line score at every break, "Due up", and career numbers on a hitter's first trip (and beside a new pitcher on wide screens).
- They run through the existing queue (`components/graphics/`), in the same corner, 66 px tall at most. The opening shows only before the first pitch. At a break "Due up" stands in for the matchup card.
- Boards make way for a manager decision and carry on after it. Brisk pacing cuts sequences short when the next play arrives; Fast keeps only the title and the line score.
- Career numbers come from finished games on this device, without the current one. Averages need the career page's minimums, 20 at-bats or 10 innings.
- No download added. Nothing animates opacity or transform.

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
