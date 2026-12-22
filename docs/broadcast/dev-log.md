# 3D Broadcast — Development Log

Newest first. Records what was done, by which agents and skills, and what was actually tested.

## 2026-12-22 — Smoother running, arms and substitutes

- Jog and run come from recorded people. Runs push off from where the feet stand, and a foot comes down on every bag.
- Arms swing from the shoulder between movements instead of moving in a straight line through the chest.
- Hips come down for a push-off gradually. They used to drop for a single frame at each stride, which looked choppy.
- People lean by the way they travel, never by the way they face.
- Pinch hitters stroll out of the dugout on their own side of the bat and take a practice swing.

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
