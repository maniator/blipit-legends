# Epics and stories

This is the backlog: every epic, with what each story is and when it is done. Current status lives only in [sprint-status.yaml](../implementation-artifacts/sprint-status.yaml), under the matching key, for example story 12.1 is `12-1-recorded-running`. Small leftovers from reviews are in [deferred-work.md](../implementation-artifacts/deferred-work.md).

- A story moves to `done` when its pull request is merged to `master`.
- Bigger work has its own requirements. Stories link to them instead of repeating them. Where there are none, "Done when" is a short summary, and the pull request has the details.
- Paused and later work stays here, and its line in the status file starts with PAUSED or LATER.

## Accessibility sprints (epics 1 to 10)

Acceptance criteria: [03-sprint-stories.md](accessibility-ux-sprint/03-sprint-stories.md) for epics 1 to 5, and the `6-1` to `10-1` files in [implementation-artifacts](../implementation-artifacts/) for the rest. Sprint 2 (epics 6 to 9) shipped in [#263](https://github.com/maniator/blipit-legends/pull/263); the focus audit (10.1) is still open.

## Epic 1: Theme audit, style guide and guardrail

### Story 1.1: F1 theme audit

### Story 1.2: F1 style guide rewrite

### Story 1.3: F1 CI guardrail

## Epic 2: Touch targets

### Story 2.1: F3 touch targets

## Epic 3: Contrast, tier 1

### Story 3.1: F6 tier1 contrast

## Epic 4: League entry regression guard

### Story 4.1: F9 league regression guard

## Epic 5: Page language guard

### Story 5.1: F10 lang guard

## Epic 6: Color-only information

### Story 6.1: F5 BSO accessibility

## Epic 7: Sharper logo

### Story 7.1: F2 logo PNG srcset

## Epic 8: Smallest font size

### Story 8.1: F4 font size minimum

## Epic 9: Contrast, tier 2

### Story 9.1: F6 tier2 contrast

## Epic 10: Focus indicators

### Story 10.1: F8 focus ring audit

Check that every control shows a visible focus ring, and record the evidence. Spec: [10-1-f8-focus-ring-audit.md](../implementation-artifacts/10-1-f8-focus-ring-audit.md).

## Epic 11: 3D Broadcast (Beta)

Watch any exhibition or season game in 3D, as an option beside Classic. Requirements and acceptance list: [docs/broadcast/requirements.md](../../docs/broadcast/requirements.md).

### Story 11.1: 3D Broadcast on master

The 3D view, its announcers, stadium sound, Manager Mode controls and offline download, labeled Beta.

- **Done when:** Merged and opt-in.
- **Pull request:** [#273](https://github.com/maniator/blipit-legends/pull/273)

## Epic 12: Players who look and move like ballplayers

From a couch, the 3D players could be real ones.

### Story 12.1: Recorded running

Players run with recorded human movement, without the leg twist on reaching a bag.

- **Done when:** No foot jump at the start of a run and no twisted leg at a bag, at every speed.
- **Pull request:** [#306](https://github.com/maniator/blipit-legends/pull/306)

### Story 12.2: Faces, height and build

Living faces, no twins on a team, height and build that follow position and ratings (never face or skin tone).

- **Done when:** No two players on a team share a face, and the bat no longer passes through the thigh.
- **Pull request:** [#309](https://github.com/maniator/blipit-legends/pull/309)

### Story 12.3: Uniforms, gloves and dirt

Loose uniforms, scanned gloves and cleats, sewn lettering, dirt that stays.

- **Done when:** Dirt survives a reload, and two teammates never wear the same number.
- **Pull request:** [#333](https://github.com/maniator/blipit-legends/pull/333)

### Story 12.4: Ballplayer habits

Gum, seeds, spitting, dugout talk and pitchers who visibly tire.

- **Done when:** Habits show in the dugout and on the field without hiding the play.
- **Pull request:** [#326](https://github.com/maniator/blipit-legends/pull/326)

### Story 12.5: Pitching, catching and fielding movement

Natural deliveries, throws, catches and tags for righties and lefties at every position.

- **Done when:** The ball meets the hand, bat and glove, and feet don't slide (ANIM-6).
- **Pull request:** [#332](https://github.com/maniator/blipit-legends/pull/332)

### Story 12.6: Home run, walk-off and win celebrations

Teammates celebrate home runs, slams, walk-offs and wins.

- **Done when:** Each celebration plays through and the next play starts cleanly.
- **Pull request:** [#323](https://github.com/maniator/blipit-legends/pull/323)

### Story 12.7: Restage the turn at home plate after a grand slam

The scoring runners and the batter meet and turn at home plate without bunching up.

- **Done when:** The slam reads clearly from the normal broadcast camera.

## Epic 13: A ballpark and picture that pass for television

The park, light, sound and cameras feel like a real broadcast.

### Story 13.1: Big screen, livelier fans and a worn park

A big screen in the park, fans who go for the ball and signs of wear.

- **Done when:** Merged with its game review findings fixed.
- **Pull request:** [#308](https://github.com/maniator/blipit-legends/pull/308)

### Story 13.2: Real clapping and cheers

Recorded claps and cheers in time with the music.

- **Done when:** Merged.
- **Pull request:** [#304](https://github.com/maniator/blipit-legends/pull/304)

### Story 13.3: Television picture

Light, film look and depth like a TV camera.

- **Done when:** Merged, with white uniforms still white.
- **Pull request:** [#324](https://github.com/maniator/blipit-legends/pull/324)

### Story 13.4: TV cameras and automatic replays

Cuts like a TV director and slow-motion replays on their own.

- **Done when:** No shot ends up among the seats, and replays never change the game.
- **Pull request:** [#329](https://github.com/maniator/blipit-legends/pull/329)

### Story 13.5: Brighter night games on Low quality

Night games are too dark to see faces and dark uniforms when quality is Low, the setting many phones get. `renderer/ballpark/lighting.ts` leaves out fill and back lights at Low.

- **Done when:** Faces and dark uniforms are readable at night on Low.

## Epic 14: Broadcast presentation and ways to watch

Everything around the play: graphics, announcers, breaks and where you watch from.

### Story 14.1: Opening, line score, due up and career graphics

Title card, lineups, line score, due up and career numbers.

- **Done when:** Lineup names are not cut off on upright tablets.
- **Pull request:** [#325](https://github.com/maniator/blipit-legends/pull/325)

### Story 14.2: Warm-ups between innings

Warm-up throws and the ball round the horn.

- **Done when:** The break never delays the next pitch at any speed.
- **Pull request:** [#328](https://github.com/maniator/blipit-legends/pull/328)

### Story 14.3: Stadium seat and radio

Pick a seat and watch from it, or listen without the 3D picture.

- **Done when:** The seat view works on an upright phone, and dugouts are not empty from a seat.
- **Pull request:** [#317](https://github.com/maniator/blipit-legends/pull/317)

### Story 14.4: Recorded TV announcers

Recorded voices from the first 3D game, a starter set up to 5 MB (VOICE-4).

- **Done when:** The starter set is recorded, credited as AI and downloads only for people who use it.
- **Pull request:** [#305](https://github.com/maniator/blipit-legends/pull/305)

### Story 14.5: Radio announcer and name recordings

The radio announcer, every generated player name, and MLB team and city names.

- **Done when:** Known names are spoken; any other name uses a description such as "the shortstop".

### Story 14.6: Announcers mention every substitution, shift and run

No change on the field goes unmentioned (MGR-2).

- **Done when:** Every kind of change has a line, checked by tests.
- **Pull request:** [#343](https://github.com/maniator/blipit-legends/pull/343)

### Story 14.7: More menu for extra 3D buttons

Extra 3D buttons move into one menu.

- **Done when:** All buttons stay reachable at 360x640.
- **Pull request:** [#345](https://github.com/maniator/blipit-legends/pull/345)

### Story 14.8: Pinch runners

Manager Mode can send a pinch runner, in Classic and in 3D (MGR-3).

- **Done when:** The runner takes the base, an open steal question is asked again, the runner gets a stats line, 3D shows and announces a pinch runner (not a pinch hitter), and help explains it.
- **Pull request:** [#300](https://github.com/maniator/blipit-legends/pull/300)

### Story 14.9: 3D shows the new game facts

The picture uses real pitch locations, the hit results from story 17.3, and each umpire's name and look.

- **Done when:** The ball crosses the plate where the engine says, then a strike-zone box can be added.

### Story 14.10: Team colors in 3D

3D uniforms use the colors picked in the team editor, with a preview from the editor.

- **Done when:** A picked pair shows in the game, and a road team that looks alike changes its colors.

## Epic 15: 3D that is fast, stable and tested

3D starts quickly, never gets stuck and works on the devices people own.

### Story 15.1: First picture ready behind the loading bar

The first 3D picture is drawn before the loading bar goes away.

- **Done when:** Merged.
- **Pull request:** [#310](https://github.com/maniator/blipit-legends/pull/310)

### Story 15.2: Results stay hidden on reload, and failed downloads can be retried

No early result while the picture reloads, and a failed 3D download can be tried again.

- **Done when:** Both have a regression test.
- **Pull request:** [#342](https://github.com/maniator/blipit-legends/pull/342)

### Story 15.3: Stricter complete-game tests

Whole 3D games checked more closely.

- **Done when:** Merged and green.
- **Pull request:** [#334](https://github.com/maniator/blipit-legends/pull/334)

### Story 15.4: Offline and announcer voice tests

Browser tests for 3D offline, voices and interruptions.

- **Done when:** Merged and green.
- **Pull request:** [#318](https://github.com/maniator/blipit-legends/pull/318)

### Story 15.5: 3D usage reports

Anonymous reports of how 3D is used and how it runs.

- **Done when:** Merged.
- **Pull request:** [#314](https://github.com/maniator/blipit-legends/pull/314)

### Story 15.6: Smooth on a computer

Remove the remaining pauses: 100 to 146 ms at inning breaks, and 1.3 to 4.3 s while the park is built.

- **Done when:** No visible pause once a game has started.

### Story 15.7: Check on real devices

The installed app on a real phone, frame rate on a phone, Safari, Firefox, a screen reader, real speakers, and season games in 3D (PERF-3, MOB-2, A11Y-1).

- **Done when:** Each one is tried on a real device and the result is written in docs/broadcast/requirements.md.

### Story 15.8: 94% test coverage of the 3D code

TEST-1 asked for 94%; the last measurement was about 86%.

- **Done when:** 94% measured, with tests that check behavior.

## Epic 16: Regular game fixes

Finish the fixes already written for today's engine. New gameplay work goes into epic 18 only.

### Story 16.1: Count kept after a caught stealing

- **Pull request:** [#292](https://github.com/maniator/blipit-legends/pull/292)

### Story 16.2: Waiting manager decisions

- **Pull request:** [#295](https://github.com/maniator/blipit-legends/pull/295)

### Story 16.3: Runner outs count toward innings pitched

- **Pull request:** [#296](https://github.com/maniator/blipit-legends/pull/296)

### Story 16.4: Imported teams no longer vanish

- **Pull request:** [#302](https://github.com/maniator/blipit-legends/pull/302)

### Story 16.5: Keep data when a database upgrade fails

Today a failed upgrade erases the player's data.

- **Done when:** A failed upgrade deletes nothing.
- **Pull request:** [#340](https://github.com/maniator/blipit-legends/pull/340)

### Story 16.6: Twelve regular-game fixes

Intentional walks asked of the right team, strategies that change strikeouts, season endings and more.

- **Done when:** Merged, with fixed-seed 3D tests adjusted.
- **Pull request:** [#320](https://github.com/maniator/blipit-legends/pull/320)

### Story 16.7: Games stuck on Unknown Team

Games reopen with their teams after a reload or an early save.

- **Done when:** No dead "Unknown Team" row is left in Saves.
- **Pull request:** [#336](https://github.com/maniator/blipit-legends/pull/336)

### Story 16.8: Readable pinch hitter list on phones

- **Done when:** The list is readable and its buttons can be reached at 360x640.
- **Pull request:** [#344](https://github.com/maniator/blipit-legends/pull/344)

### Story 16.9: Called third strikes as rare as in the majors

About a quarter of strikeouts should be looking.

- **Done when:** Strikeouts and walks stay in range.
- **Pull request:** [#330](https://github.com/maniator/blipit-legends/pull/330)

### Story 16.10: Skipped season games are really played

Games you skip are simulated instead of given a random score.

- **Done when:** Standings and stats come from played games.

### Story 16.11: Season teams can't be lost

Two ways to lose teams: deleting a team that is in an active season, and generating teams again from the same seed, which deletes the old ones. The second also covers "already exists" errors when creating a season.

- **Done when:** Neither loses a team, each with a test.

### Story 16.12: Decision countdown problems

A manager decision can run out while the substitution panel covers it, and a waiting decision squashes the scoreboard.

- **Done when:** The clock stops while the panel is open, and the scoreboard keeps its size on phones.

### Story 16.13: Game start and finish reports

Anonymous reports when games start and finish.

- **Done when:** Merged.
- **Pull request:** [#337](https://github.com/maniator/blipit-legends/pull/337)

## Epic 17: Truer calls, hits and umpires

Real places for pitches and hits, and umpires who are people.

### Story 17.1: Real pitch locations

- **Pull request:** [#312](https://github.com/maniator/blipit-legends/pull/312)

### Story 17.2: Named umpire crews

Every game has its own crew, and each umpire calls the zone a little differently.

- **Done when:** The seed picks the crew.
- **Pull request:** [#315](https://github.com/maniator/blipit-legends/pull/315)

### Story 17.3: Hit locations, fielding, errors and weather

Pitch, batter and weather decide where the ball goes, and a fielder has to get it.

- **Done when:** Hits, errors and double plays are in range over many seeded games.
- **Pull request:** [#331](https://github.com/maniator/blipit-legends/pull/331)

### Story 17.4: Ball and strike challenges

Umpires miss some calls, and each team can challenge two, kept when won.

- **Done when:** Code review and game review done, a missed call places the pitch on the right side of the edge, and 3D shows the challenge.
- **Pull request:** [#313](https://github.com/maniator/blipit-legends/pull/313)

### Story 17.5: Challenges on outs at the bases

Challenge safe and out calls.

- **Done when:** An overturned out puts runners, runs and the inning back correctly.

## Epic 18: New game engine

Replace today's engine with one where every player decides for themselves, with all of Manager Mode kept. The requirements are in the new engine PRD, `_bmad-output/planning-artifacts/new-engine/prd.md`, which arrives with [#338](https://github.com/maniator/blipit-legends/pull/338). Its list "Fixes that must carry over" is the only copy of that list; add new ones there. Each story below is one piece from "Who builds what".

### Story 18.1: Core and referee

Seats, steps, randomness, events and rules, in `packages/engine`.

- **Done when:** See the PRD, piece 1.
- **Pull request:** [#338](https://github.com/maniator/blipit-legends/pull/338)

### Story 18.2: Pitch, swing and call

- **Done when:** See the PRD, piece 2.

### Story 18.3: Ball, fielders and runners

Includes runners thrown out going for an extra base, foul pop-ups, bunts as real balls and relays.

- **Done when:** See the PRD, piece 3.

### Story 18.4: Manager Mode and screens

- **Done when:** See the PRD, piece 4.

### Story 18.5: Records and season games

- **Done when:** See the PRD, piece 5.

### Story 18.6: 3D and Classic playback

- **Done when:** See the PRD, piece 6.

### Story 18.7: Remove the old engine

- **Done when:** Every fix on the carry-over list has a passing test, and the other conditions in the PRD are met.

## Epic 19: Teams, saves, leagues and stats

Seasons you can trust, then playoffs, injuries, trades and carry-over. The requirements are in the league PRD, `_bmad-output/planning-artifacts/league-module/prd.md`, which arrives with [#341](https://github.com/maniator/blipit-legends/pull/341) and waits for the owner's review. Nothing is built before that. Once approved it replaces the order of versions 2 to 4 in `league-mode-distillate/` and closes [docs/pre-v2-backlog.md](../../docs/pre-v2-backlog.md) Block B.

### Story 19.1: Review the league requirements

- **Done when:** The owner approves the plan.
- **Pull request:** [#341](https://github.com/maniator/blipit-legends/pull/341)

### Story 19.2: A season you can trust

Includes the three leftovers from League v1: no duplicate generated teams (D-01, LG-3), the league page link (D-02, LG-26) and the lock in the team list (D-03, LG-27).

- **Done when:** See the PRD, release 1.

### Story 19.3: The final

- **Done when:** See the PRD, release 2.

### Story 19.4: Bigger leagues and full playoffs

- **Done when:** See the PRD, release 3.

### Story 19.5: Your roster matters

- **Done when:** See the PRD, release 4.

### Story 19.6: Trades

- **Done when:** See the PRD, release 5.

### Story 19.7: Years instead of single seasons

- **Done when:** See the PRD, release 6.

### Story 19.8: League plans waiting on a condition

24 teams with 120 games, managing every team, minor leagues.

- **Done when:** See the PRD, release 7.

## Epic 20: Extra 3D features

Approved ideas set aside until hit locations and fielding (17.3) are done. Each has a branch with the work so far.

### Story 20.1: Highlights after a 3D game

Play the best plays in a row from the final card.

- **Done when:** Works for any game watched from the start, without hints before the end.

### Story 20.2: Photo mode

Pause, move the camera and save a clean picture.

- **Done when:** The saved picture has no controls in it.

### Story 20.3: Next big moment button

Runs ahead quietly and stops before a tense at-bat.

- **Done when:** Judges only the situation, never the coming result, and always stops for manager decisions.

## Epic 21: Team looks and help

Small additions outside the game itself.

### Story 21.1: Choose team colors in the editor

A color picker for each team.

- **Done when:** Merged after the data fix in 16.5.
- **Pull request:** [#322](https://github.com/maniator/blipit-legends/pull/322)

### Story 21.2: Searchable help site

How to Play becomes several pages with search.

- **Done when:** Merged.
- **Pull request:** [#316](https://github.com/maniator/blipit-legends/pull/316)

### Story 21.3: Help for 3D Broadcast and pinch runners

The two topics the help site still owes.

- **Done when:** Both topics are found by search.

## Epic 22: Project tools and older open work

Reviews, checks and pull requests from before the 3D work.

### Story 22.1: Game review skill

- **Pull request:** [#335](https://github.com/maniator/blipit-legends/pull/335)

### Story 22.2: Ten reviewers for game reviews

- **Done when:** Merged.
- **Pull request:** [#346](https://github.com/maniator/blipit-legends/pull/346)

### Story 22.3: Own checks for the 3D browser tests

3D tests run apart from the required checks, and checks for replaced commits stop.

- **Done when:** The last browser shard can be a required check again, and 3D has one check that always reports.
- **Pull request:** [#339](https://github.com/maniator/blipit-legends/pull/339)

### Story 22.4: Game session refactor

Separate exhibition and season game pages, Block A of [docs/pre-v2-backlog.md](../../docs/pre-v2-backlog.md).

- **Done when:** Merged, or closed if the new engine's screens replace it.
- **Pull request:** [#270](https://github.com/maniator/blipit-legends/pull/270)

### Story 22.5: Dexie storage migration foundation

First step of a move from RxDB to Dexie. Closed without merging on 2026-12-22, because nothing in the current plans needs it and its code would have to be rewritten. The idea is story 23.11.

- **Done when:** Merged or closed.
- **Pull request:** [#248](https://github.com/maniator/blipit-legends/pull/248)

### Story 22.6: PostCSS update

- **Done when:** Merged or closed.
- **Pull request:** [#271](https://github.com/maniator/blipit-legends/pull/271)

## Epic 23: Later, once the current work is in

Wishes and plans kept for later. Each needs its own requirements before work starts.

### Story 23.1: Play it yourself

Pitch, swing, field and run yourself.

- **Done when:** Requirements written; the new engine already has a seat for a person.

### Story 23.2: More manager calls

More control, like baseball sims of the late 90s and early 2000s.

- **Done when:** Requirements written.

### Story 23.3: Real ads on stadium signs

Paid ads in the park. Settle first whether MLB team and city names may be used in a game that earns money.

- **Done when:** The names question is answered, then requirements are written.

### Story 23.4: Height and weight in player stats

Stored and editable, and matched by the 3D body.

- **Done when:** A changed height shows in 3D and sets the strike zone.

### Story 23.5: Varied stadiums and jerseys

Different parks and jersey designs.

- **Done when:** Requirements written.

### Story 23.6: 3D as the default view

New games open in 3D.

- **Done when:** The owner gives a final yes.

### Story 23.7: Screens in their own package

Move the screens to their own package in the monorepo.

- **Done when:** The app builds from the new package with no visible change.

### Story 23.8: Light and dark mode

Stages A to E in [light-dark-mode/plan.md](light-dark-mode/plan.md).

- **Done when:** See the plan.

### Story 23.9: Settings page

The `/settings` page from [docs/settings-ia.md](../../docs/settings-ia.md).

- **Done when:** See the spec.

### Story 23.10: Faster team and save lookups

The list in [docs/future-tasks/perf-big-o-audit.md](../../docs/future-tasks/perf-big-o-audit.md). Item 2 is fixed; check the others against the code first.

- **Done when:** See the audit.

### Story 23.11: Replace RxDB with plain Dexie

RxDB, the database library, is pinned to a beta and limits how many tables can be open: 16 there, 13 in the current release. It also can't save to two tables in one step. Dexie, which RxDB uses underneath, has neither limit.

- **Starts when:** The old engine is gone (18.7), and the storage module, the only code that touches the database, is in together with backup and restore (19.2). Even then, only if a 14th open table is needed, a browser or security problem has no fix in an RxDB version that fits, or RxDB is shown to cause slowness or lost data.
- **Start fresh:** [#248](https://github.com/maniator/blipit-legends/pull/248) is reference only. Its branch, `storage/dexie-migration-foundation-v2`, keeps the plan.
- **Keep from it:** Old save files must still import, so their signature key `ballgame:rxdb:v1` never changes. Copy the data once, never reset it, and never write to both databases.
- **Fix in its plan:** The copy leaves out seasons and the new engine's games. If it is cut short, the next try refuses to run. Switching back to RxDB can leave games behind on the other side. Its newer Dexie can't load beside the one RxDB brings.
- **Done when:** A real old database, seasons included, opens with every record intact, an interrupted copy finishes on the next try, and RxDB is gone.
