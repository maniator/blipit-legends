# Decision log: new game engine

## Naftali's decisions

- 2026-12-21 8:01 PM ET: replace the engine (decision card). Manager Mode is rebuilt, every seed plays differently, balance is redone.
- 8:01 PM: "the ui and how everything looks is separate." Screens stay.
- 8:00 PM: skipped league games must be really played.
- 8:02 PM: write a GDS PRD, debate it in party mode with a swarm; publish as an artifact with architecture diagrams.
- 8:16 PM: build it, as a monorepo with the engine as its own package, and eventually retire the old engine.
- 8:17 PM: remove the old engine as soon as the new one is ready, since this is a beta. No 90-day wait. Unfinished old games become view and export only.
- 8:17 PM: spell out the database and leagues, and commit the requirements to the repository.
- 8:23 PM: asked whether to use an open source event emitter. Answer below.
- 8:34 PM: "Lgtm too" to the database and leagues section and its league changes (no restart, rotation, all games tire pitchers; for new seasons tired pitchers do worse, head-to-head tiebreak, even home games, pitchers bat with the DH off).
- 8:34 PM: leaving a league game loses it today. The new engine gets its own requirement for that, FR-36.
- 8:36 PM: "The engine is the gameplay, not the stats etc." Teams, stats and leagues become a second package with its own PRD.
- Earlier: playing it yourself is not V1 but must be supportable. Challenges approved, then paused.

## Settled in party mode, round 2 (Samus, Cloud, Buck, John, Link; Sally in round 1)

- Silence on a manager prompt = no order, never the AI manager. On a managed team nobody steals or bunts without a yes.
- Future person gone quiet: no swing = take; on a fielder or runner the AI keeps the body moving but makes no daring choice. Cloud prefers standing still. Playtest when built. Seat contract supports both.
- The live ball starts at delivery (Buck), not at contact.
- Steal % is a forecast from the same race rules, 256 spare dice sets, computed once and stored in the question.
- One rule set for watched and skipped games. A quiet pitch ends the live part at once. League days run in a background worker, one game at a time.
- Structure from the per-player prototype; rules, ratings and tuning from "Add real hit locations and fielding" (branch claude/project-thread-eugq1t, context/ballInPlay, policy.ts, src/test/calibration).
- Manager Mode is built early. Contract tests are permanent; rate tests are redone when pitches and races are real.
- V1 rules in: groundout advances, relay double play, errors, HBP, WP/PB, dropped third strike, infield fly, tag-ups, time plays, ground-rule double, simple rundown, one relay man, walk-off scoring, extra-inning runner. If time: throws to first. After: challenges first, pickoffs, long rundowns, balks, steal of home, interference.
- Snapshot restores a game; recorded answers replay on the same engine version only. New collections, old `saves` schema untouched.
- Two seams: read-only screen view, and records that read the new game directly.
- Own math functions (no Math.sin etc. inside the engine), lookups for random draws, 20 ms steps, brains think every 100 ms.
- 3D track: about 5 KB a play, in memory only (arithmetic, not built).

## Settled in party mode, rounds 3 and 4 (Cloud, Link, Samus, Buck, John), 2026-12-21

- Two new collections, `engineGames` and `engineEvents`. No existing collection changes its layout; `schemaVersion: 2` marks finished games and player rows made by the new engine.
- Each collection is its own IndexedDB database, so nothing can be written to two of them as one step. A pitch is therefore one write to one record. Events move to `engineEvents` between half innings.
- A league game's `engineGames` id is its `seasonGames` id, so one fixture can't have two games. A live record beats the schedule's status.
- A finished game is one record holding everything that follows from it. The rest is updated from it in a fixed order with finished values, and repeated on startup until it is marked settled.
- Only key, status, updated, season game and format are declared fields; everything else is in one open `body`, so it can grow without an upgrade.
- An answer is saved before its result shows, so closing the app can't undo a decision.
- The code that wipes the database after a failed upgrade goes before the new collections ship.
- A begun league game can't be restarted. Season rules (tired pitchers, tiebreaks, even home games, the DH setting) change only for new seasons, through the rules version each season already stores.
- Events: no emitter inside the engine, which returns an ordered list. Around it, Nano Events 10.0.0 (MIT) in a small wrapper, two channels, _happened_ and _shown_. Records get the list directly. Tested against Mitt 3.0.1 (no release since 2023; same failure behavior), RxJS 7.8.2 (3 KB if RxDB ever goes; Link preferred it, because it is already there and isolates errors) and EventTarget (not typed by kind).
- Disagreements kept: Buck wants pitch counts to drive rest in version 1 (stored now, used later) and a one-game playoff for ties (head-to-head instead).
- "Fix intentional walks and other game bugs" agreed: season code stays, only the part that plays one game is swapped (`gameplay/sim/headless.ts`).

## Measured by the party

- Prototype: 1.4 ms per ball in play and 0.85 ms per steal in Node; steal safe 23% (majors 77%). Estimated 15-game day on a phone: 6 to 9 s with quiet exit, 17 to 26 s without.

- Saving one 55 KB record: 11 ms on desktop Chromium, 36 ms at four times slower. Two records: 20 and 63 ms.
- Confirmed by test: a failed upgrade wipes the database; closing at the day's last result blocks a season with no team of your own.

## Reviews

- GDS PRD validator (independent): 14 findings, all applied.

## Interfaces

In `packages/engine/src/contract`. `advance(game, { answer?, orders?, until })` returns `{ game, events }`. An open question pauses the game. Folders: `packages/engine/src/{contract,math,random,people,physics,brains,referee,steps,book,testing}`; in the app, `src/features/gameplay/engineAdapter`, `src/storage/engine` and `src/features/league/engineSim`.

## Backlog league plans, checked 2026-12-21

- Sources: `league-mode-distillate/`, `docs/pre-v2-backlog.md`, `docs/league-v1-followup/08-deferred-to-v2.md`. None is blocked.
- RxDB 17.7.2 allows 13 open collections, against 16 in our 17.0.0-beta.7. After the old engine goes, `saves` and `events` are opened only on demand.
- Seasons of 480 to 1,440 games are planned, so skipped games keep no play list, and totals are recounted only for the two teams that played.
- Replaying a game from its seed works only on the engine version that played it. Later, the stored play list is shown.
- Awards need putouts, assists and errors per fielder and inherited runners per pitcher, so the book records them.

## After the approval, 2026-12-21 evening

- Naftali: "make sure the new engine has all the other fixes we are working on (or just make all of them there instead of doing 2x the work)". Written fixes finish in today's game, everything not yet written goes only into the new engine, and prd.md lists each fix with its test as a condition for removing the old engine.
- Pull request 331 finishes in today's game. Both threads recommend it: it is hours from done, and piece 3 starts from its rules. "Add real hit locations and fielding" then takes piece 3.
- Naftali: "ai manager should be deterministic as possible". The computer manager rolls no dice (FR-37). It sends a runner when the forecast clears its threshold, higher with nobody out or the game apart; bunts from the 7th with nobody out, tied or down one, a runner on and a below-average bat; walks a batter only when the next one is clearly worse; and changes pitchers at a fixed count that trouble lowers.
- Steal forecasts use one fixed set of spare dice, so the same people in the same places always show the same chance.
- Pitchers' and batters' own choices keep seeded variety.

## Pull request 270, 2026-12-22

- 6:22 AM ET, Naftali: "we should take over 270 and incorporate it into the new engine". At 6:24 AM it got its own thread, "Bring PR 270 into new engine".
- 270 was written by Copilot in May and carries on from 264, which was closed unmerged. It is about pages, seasons and team storage, not gameplay, so no engine interface changes.
- An architect, a developer, a designer and a player went through it. The list of what is kept, who builds it and what is left behind is in prd.md, "Brought over from pull request 270".
- The ideas are built again on today's code. 270's own files are older than the fixes for reloading and resuming.

## Checked against the backlog, 2026-12-22

- Naftali, 6:14 AM ET: pieces merge as they pass review. Making the new engine the default, and removing the old one, each need a separate yes.
- Naftali, 2026-12-21 10:04 PM: challenges come "much later after the new engine is settled". So the old engine's removal doesn't wait for them.
- Skipped league games are really played in today's game too, by [379](https://github.com/maniator/blipit-legends/pull/379).
- The stories, their order and what each one needs are Epic 18 in `epics.md`.

## Piece 1 measured, 2026-12-21, after the review fixes

- 1,000 full games: all finish, every book adds up, no play hits the time limit (longest 14.3 s of play).
- Per team per game, average teams, before tuning: 4.11 runs, .259 average, .325 on base, .286 on balls in play, 18.3% strikeouts (42% looking), 8.6% walks, 1.45 home runs, 0.44 errors, 1.30 double plays, 3.67 pitches per batter, 8.6% of taken pitches called wrong, 36% called strikes. Pieces 2 and 3 tune these.
- Steals, 200 games each: none between teams where everybody is exactly average, 0.82 tries at 79% when players differ by up to 10 points, 1.5 at 82% at 20 points.
- About 0.18 s a game with four running at once on the test machine, more than half of it steal forecasts.
- Sizes over 300 games: book 16 to 35 KB, finished save 24 to 42 KB, live save at most 70 KB, setup 8 KB, events 170 to 425 KB.
- 100 games with picture tracks come out the same, byte for byte, in Node and Chromium 159. Firefox and Safari not tried: this machine has neither.

## Reviews of piece 1, 2026-12-21

Three code reviews (one with no context, one hunting edge cases, one against the requirements) and a game review.

- Fixed, each with a test: a caught fly let a runner who left early score; two runners could end on one bag; a steal's chance ignored the runner on third; an open question could be lost when the other side changed pitchers; a pitcher who never threw was listed as the starter; orders waiting at the end of a game vanished; nonsense orders were accepted; a half inning could be filed twice; earned runs, runs batted in, errors and fielder's choices were scored too loosely; anyone could take the mound; a stranded runner could freeze a play until the time limit.
- Computer manager: steals, bunts and walks look at the score and the inning; the best reliever pitches the save; a starter who is being hit comes out; a pinch hitter must be clearly better.
- Added to the interfaces, so later pieces change no shape: throws to a player as well as a bag, umpires, weather, four pitch types, a bunt as an answer to "swing?", the manager's sign shown to a person at bat, the call and pitch kept while a ruling can still be reviewed, and the version that continued an old save.
- The fixes were then reviewed again, code and game. That found 14 more, also fixed with tests: a runner who was going on a caught fly went back and then ran off again, into a double play; a bunt sign or a steal was forgotten after one foul; a wild pitch was announced when nobody moved; an unanswered shift prompt cancelled a standing order; a throw to oneself froze a play; damaged saves and orders with missing parts got through; a pitcher who is his own designated hitter lost his bat when relieved; a new pitcher could replace the pinch hitter in the box. Their fixes are tested but had no third review.
- Settled there: a bunt stays on until two strikes, a steal is tried again after a foul, a batter told to bunt lets a pitch far outside go, and a pitching change ordered while someone bats for the pitcher waits for the next half inning.
- Layers are enforced: each folder of the engine may import only from the ones below it.

## Shapes settled for piece 3, 2026-12-21

"Add real hit locations and fielding" read the interfaces before the merge and asked for five changes. All are in, with tests:

- `BallPath` is a list of points (tick, x, height, z) with straight lines between them, plus when it lands. A plain arc is sampled every tenth of a second, which is never more than 2 cm off.
- Foul pop-ups: the call waits until the ball is caught or down (`LivePlay.foul`, `over: "foul"`). Swings don't produce them yet.
- `Effort` (routine, running, dive, leap) is on every fielded ball and mistake. Only a routine chance can be an error, by rule 9.12, so a fly bobbled on the run is a hit. Picking a ball up off the ground counts as routine.
- `dive` and `leap` are things a fielder can do. One that comes up empty is a `missed` event, never an error.
- `playOver` carries the launch and the landing spot.
- FR-14: a player who does something that isn't routine gives a reason, a chance and the alternative, in a `chose` event. Runners taking an extra base do so already.
- This change was reviewed, code and game. It found no blocker and nine smaller things: eight are fixed with tests, such as a throw ordered during a dive being lost and a bunt sign that could carry over to the other team. The ninth, unearned runs after a dropped foul fly, is on piece 3's list.
- After it, 1,000 games are clean, and errors are 0.49 a team per game.

## Piece 4, Manager Mode and the screens, 2026-12-22

- The screens don't change to fit the new engine. An adapter, `src/features/gameplay/engineAdapter/`, shows the engine's game in the shape that today's screens read, and writes the play-by-play in today's words. The app plugs it in through `context/newEngine.ts`, and it is downloaded only where it is switched on.
- It stays hidden: `_newEngine` set to `1` in the browser's local storage turns it on. League games stayed on today's engine until piece 5 could keep their results; they follow the switch too now.
- Its games were not saved and did not count in career stats until piece 5. A save made by today's engine opens on today's engine, whatever the switch says.
- Three additions to the engine's interface, agreed with "Replace the game engine": a game can be moved on to `"now"`, so that several changes fit between two pitches; the last choice of a player is kept as `Game.chosen`; and a pinch hitter can be sent up with a style.
- Any text works as a seed. Text that isn't a seed the app made itself is hashed in full, so review-1 and review-2 are different games.
- Words that today's engine has no use for, such as errors, wild pitches, hit batters and runners thrown out, are new lines in the play-by-play.
- A replaced hitter keeps a row in the batting stats, under whoever has the slot now.
- A steal the computer or the manager wasn't asked about is looked at again when something about it changes: the runner, the people in the race, the settings or who manages. Found in the review: the question was lost for the rest of the at-bat.
- A steal question stays open when a pinch runner comes in, at the new runner's chance, however small. That is how today's game does it.
- Switching a tactic off doesn't close a question that is already open. That is today's behavior too.
- One pinch hitter sent up from the prompt makes one entry in the decision log, the answer. An answer nobody gave in time is logged as `skip:timeout`.
- An order the engine refuses is written to the developer log with its reason. The screens stay silent, as today.
- Where the new engine is on but can't be loaded, or can't play the teams, today's engine plays and the game is saved as usual.
- Browser tests that load a save with a waiting decision can't run on the new engine. In the browser, `new-engine.spec.ts` starts new games and plays on to the first question. The other questions, the pinch-hitter list and pinch runners are tested on the same screens in `managerModeScreens.test.tsx`.
- Hitters tire on the new engine by today's numbers, from about the fourth turn at bat, so that the prompt's "fatigue" is what happens. Found in the review: turns were counted and had no effect.
- The pinch-hitter list keeps today's order. The computer picks by the engine's own.

## Piece 2: pitch, swing and call, 2026-12-22

- The pitcher picks a pitch and a target by the count, the batter's side and what this batter has already seen. The ball then misses the target by an amount that depends on control and tiredness. The batter judges where it will cross and when, from a look that a good breaking ball spoils, and swings at what he thinks he sees. Contact, a foul, a miss and how the ball leaves the bat all come from how far off the bat was.
- `Situation.thrown` is new, agreed with "Replace the game engine": the pitches this batter has seen from this pitcher. It is empty again for a pinch hitter or a new pitcher in the middle of a count.
- A foul 25 degrees up or more, and no more than 100 degrees from center, is a `Launch` past the foul line, so that a fielder can catch it. Asked for by "Build fielding in new engine".
- Umpires: each misses at their own rate and has a tight, average or wide zone. Misses happen at the edges.
- Protect gives up power for contact. So does everyone with two strikes, but much less.
- The computer runs on the first pitch only with a chance well above what it needs, and otherwise waits for a count that suits it. The rule uses the count and how far above its threshold the chance is, and no dice.
- Numbers of a pitch and a hit are rounded where they are made (4 decimals or fewer). It saves about 3 KB in the middle of a long inning.
- The limit on the live game record went from 80 to 100 KB. One game in 120 reached 84 KB, in an inning of 245 events.

Measured over 1,000 games each, after the reviews below. Runs and averages wait for piece 3.

| Teams     | Strikeouts | Looking | Walks | Home runs | Called strikes | Umpire misses | Pitches per batter |
| --------- | ---------- | ------- | ----- | --------- | -------------- | ------------- | ------------------ |
| Average   | 21.9%      | 24.7%   | 8.6%  | 1.17      | 31.0%          | 7.1%          | 3.83               |
| Starter   | 22.0%      | 24.0%   | 8.7%  | 1.14      | 30.7%          | 7.1%          | 3.83               |
| Generated | 22.5%      | 23.5%   | 8.8%  | 1.00      | 30.7%          | 7.1%          | 3.83               |
| Strong    | 21.7%      | 26.8%   | 8.3%  | 1.42      | 31.8%          | 7.4%          | 3.83               |

Home runs of average teams are in range. Generated teams hit fewer and strong teams more, as their hitters are weaker and stronger. The ball's real flight in piece 3 settles them.

Games won against the same team playing Balanced, 2,400 each: Patient 53.1%, Power 52.5%, Aggressive 51.5%, Contact 49.3%.

### Reviews of piece 2

One code review and one game review, each by a reviewer who had not written it.

- A pitch is harder to read from the side the batter stands on, a slider most and a changeup hardly. Before, sides made no difference, though both managers acted on them. A batter from the other side now strikes out about 4 points less.
- Velocity counts for more and movement for less. Before, a hard thrower was no better than a soft one.
- A tired pitcher loses stuff first and only some aim. Before, he hit far too many batters.
- Protect costs more power. It cuts strikeouts by 5 points, and is about even in value, so it is a real choice.
- The sign to swing on 3-0 means a pitch that is good to hit, not anything near the zone.
- The computer doesn't send a runner while its own bunt sign is on, and may run on the first pitch with 8 points to spare instead of 10.
- A bench player who has to pitch counts as a new pitcher. Broken counts, pitches and umpires in a save or a setup are refused.
- **Left as it is:** changing strategy during an at-bat. Aggressive first and contact with two strikes won 52% of 3,000 games against Balanced, about the same as always Aggressive.
- A second reviewer checked the fixes. They found that a save with an impossible pitch, swing, count or strategy could still open and then hang, and that a bench player who pitches in extra innings wasn't charged with the runner on second. Both are fixed with tests.

## Piece 3 built, 2026-12-22

The fielding rules and numbers of pull request 331 were the start. What changed on the way:

- **The park is the 3D one:** 122 m to center, 100.6 m down the lines, a 2.6 m fence and a low wall beside the field, so pictures and plays agree on what is over the wall.
- **Balls really fly:** drag, lift, wind and air temperature, 100 steps a second. They bounce, roll to a stop on the grass and come back off walls.
- **People speed up and slow down.** Three fields were added to the interfaces for it, agreed with "Replace the game engine": a fielder's speed in both directions, a runner's pace, and whether this batter was let off by a dropped foul fly.
- **Fielders weigh their throws.** Each possible out counts by its chance and its worth, and a relay to first adds to it. That is why they now turn two instead of throwing to third.
- **Runners judge a race the way the forecast does:** when the ball gets there against when they do. They want more time to spare for a risk that pays less, and they are sometimes wrong, because a throw is never exactly as fast as expected.
- **Errors come only from routine chances**, as before (rule 9.12).
- **Poor gloves cost less than good ones save**, point for point. With an even scale a team at the bottom won 34% of its games, not 41%.
- **Line drives:** runners freeze and go back. They were doubled off every time before.
- **With runners on first and third,** the one on third goes home on a grounder up the middle.
- **Speed:** a steal forecast keeps every race it has run, so a closer look only adds to a quick one.
- **How rates are tested:** whole games between average teams, on the swings of piece 2. Until those were in, the test hit balls of its own. `ENGINE_GAMES=1000` runs it at full size.
- **Steals.** Most hitters on the teams that ship with the game are as slow as the ratings allow, so nobody on them ran. Below average a point of speed now counts 0.4 of one above it, a stealing runner starts 5.5 m off first or 7.7 m off second, and jumps differ more from one try to the next.
- **The computer runs by rules:** it goes on the lowest chance with an out on the board, a close game and a light bat up, wants more in any other spot, and a little less for its quickest runners, so that slow teams run too. It never goes below the manager's own limit.
- **The steal forecast spreads its jumps evenly** instead of drawing them. With 256 races drawn at random, the same draws came up in every game and the number was 2 to 3 points too high.
- **After the reviews:** a relay from the outfield to home takes over at 92 m instead of 72. High pops near the infield send runners back. With two out the sure out comes first. Infielders wait for whoever covers the base.
- **After the second reviews:** a runner stays at a bag until the one ahead has reached the next. Fielders see a fly that is low enough for only an instant at the wall, so runners tag up on it. A run that was nearly in when a throw got away stays earned and batted in. The chance recorded with an extra base or a tag-up was far too low and now follows what happened in 280 games. A save with a hole in the middle of a play is refused.
- **On piece 2's swings**, agreed with its thread, these things changed:
  - **Fair balls bunch toward the middle of the field.** They were spread almost evenly from line to line, which made 2.4 doubles a team. This moves no ball across a foul line.
  - **Hitters pull the ball**, grounders most and hard hit flies next: 48% of grounders are pulled and 17% go the other way.
  - **A bat over the ball drives it down harder.** Too many balls left at 5 to 10 degrees, and most of those get through, so .323 of balls in play fell for hits. About one contact in 300 turns into a foul because of it.
  - **The computer runs on the first pitch only with 7 points to spare**, and after it on any count with fewer than three balls. This replaces what piece 2 says about counts. Waiting for a strike had halved its steals. Now about a third of them come on each of 0-0, 0-1 and 1-0. It also asks for 1 or 2 points less than before.
  - **Contact** gives up less exit speed than piece 2 gave it, because it had become the weakest strategy.
  - **Small changes to hold the ranges:** a quicker pivot (0.6 seconds) and release (0.78), slightly fewer mistakes, and poor gloves cost a little less, because a team of them won 38% where 41% is wanted.
- **After the third reviews:** infielders take the choppers that a pitcher or catcher can only hold, since those were hits 97% of the time. A catcher with the ball at the plate counts as covering it. Before, the pitcher left third to join him and the batter walked there for a triple, in 1 of 40 games.
- **Not changed after them:** a watcher who knows the rules can tell when the computer will run, because it rolls no dice. That was Naftali's wish for the computer manager.
- **Measured over 1,000 games that weren't used for tuning**, for each team in a game: 4.43 runs, 5.23 singles, 1.80 doubles, 0.11 triples, 1.18 home runs, .289 on balls in play, 0.50 errors, 0.72 double plays, 0.82 steals tried with 79% safe, 22.3% strikeouts and 8.5% walks. Against Balanced, 2,000 games each: Aggressive wins 52.4%, Power 51.9%, Contact 49.6% and Patient 49.1%.
- **Home runs taken away** (asked for by Naftali, in a pull request of its own). An outfielder who can get to the fence in time goes there, and leaps with a foot against it: 3.4 m at the glove, where a leap in the open reaches 3.05. The glove waits until the ball is as low as it gets. It works a little more than half the time. About 20 are taken away in 1,000 games. Runners on third tag up on every fly to the wall, and the one on first waits on the way to second. The majors had 49 in 2022 and 73 by late 2023 ([Sports Info Solutions](https://www.sportsinfosolutions.com/?p=3699), from search extracts), which is 20 to 30 in 1,000 games. The finished play says `robbed: true`.
- **How good a player is now reaches the engine as it should.** Only fielding was put on the engine's scale. The other ratings went in as the presets of today's game, three times too strong and rounded to steps of 5 or 10, so teams whose hitters are below average in the editor scored too little: 3.1 runs a game in leagues and 2.9 for the test teams. Every rating is now (number - 60) / 3, from the number itself. Leagues play at about 3.8 to 3.9 runs with 23% strikeouts, and starters go 5.7 to 5.8 innings (240 games). A seed plays a different game than before. The test teams are still low, at 3.3 (100 games), and closing the rest of the gap belongs to story 18.12.

## Speed, rest, strategy on the bases and scoring, 2026-12-22

- **A skipped game takes about 90 ms on the test machine, down from 310.** Half the time went into racing every possible steal before each pitch. The rest came from working out things more than once in a play. All of it but the steal forecast left every game exactly as it was.
- **The steal forecast is a formula now:** pitch, release and throw against the runner's lead and speed. The computer and a person go by the same number. The 256 races it replaces used the same dice for everyone and were 1 to 3 points too high in places. Over 576,000 races the formula is within 1 point in every five-point band with 5,000 tries (FR-19), and in 1,600 whole games the computer's steals were safe 78.9% of the time where it said 79.1%.
- **A team's strategy counts on the bases again.** Aggressive takes 0.35 m more lead and tries for extra bases with 0.12 seconds less to spare. Contact does a little of that, Power gives a little up, and Patient gives up most: 0.25 m and 0.08 seconds. In league games a manager is asked about a steal about 5 times a game on Balanced and Aggressive, 3 on Power and once on Patient. Twice these leads left Patient without a single question in 1,500 games. The forecast knows the lead, and an open question is asked again when the strategy changes. A pinch hitter's own style is only for the bat.
- **Rested relievers come first.** Of two equal arms the fresher one comes in, for a lead, a close game or a lost one, and a pitcher who came in tired leaves sooner. A much better arm still comes in tired, and nobody is ruled out. The best arm is held back for a lead in the ninth, unless everybody else is worn out.
- **Average is now what the app's teams average.** 60 counted as average, but hitters from the app's generator average 50 (45 for speed) and their pitchers 53, so every league played a little below the level the engine is tuned on. Measured from those numbers, league teams score 4.30 runs a game (1,600 games; 3.8 to 3.9 before), and the kinds of teams in the tests 4.4 to 5.1.
- **With two strikes a good hitter no longer takes more close pitches than others.** On strong teams 30% of strikeouts were called, where 21% to 27% is wanted.
- **Gloves were worth a little too much** after the wall catches: a team at 100 won 60% where 58% is wanted. Good ones count 0.85 of what they did and poor ones a bit more. The test now plays every pair of teams both ways round.
- **Pitchers leave a little sooner.** Staffs used 3.6 pitchers a game where the majors use 4.3. Now it is 3.8 in leagues and 4.3 for average teams. A starter with a shutout from the seventh on gets 17 more pitches to finish it.
- **The computer steals a little more**, 0.8 times a game in leagues instead of 0.6.
- **Naftali asked that every change stays close to the majors.** `majors.ts` compares 22 numbers with the 2026 season from Retrosheet, and two tests fail when one leaves its range.
- **Still open:** games are a little too close. In leagues 31% are won by one run (majors 27.5%), 22% by five or more (28.6%), and 12% go to extra innings (8.6%). Giving pitchers good and bad days, 8 points up or down, changed none of it.
- **Left by the reviews of this step:** nobody steals with two outs, which real teams do often. Runners take fewer extra bases on singles than in the majors (first to third 20%, second to home 40%, over 1,596 games). Few saves, because league bullpens hardly differ and the best arm is sometimes used before the ninth. A reliever may leave before he has faced three batters. No manager knows that a no-hitter is going, because the situation doesn't count hits.

## Seven pitches, and speed that comes back off the bat, 2026-12-22

Asked for by Naftali, together with staying close to the majors.

- **A fast pitch comes off the bat harder.** Each mile an hour of the pitch adds about 0.18 to a ball hit flush, and less to one hit off center. Physicists measure about 0.2 ([Alan Nathan](https://baseball.physics.illinois.edu/)).
- **Three new pitches: sinker, cutter and splitter**, beside the fastball (the four-seam one), slider, curveball and changeup. Batters see a sinker higher than it ends up, so they beat it into the ground and rarely miss it. The splitter is missed most. Only a four-seam fastball is thrown up high on purpose. A sinker takes 1.1 m/s off the ball: without that, pitchers who lead with one gave up 0.8 runs a game more than others.
- **Each pitcher has three to six of them, for good.** They follow from the player's name alone, so nothing new is stored and no team changes. A player who gets another name throws other pitches. They followed from the id at first, but the teams that come with the app get new ids on every device, so the same pitcher threw other pitches on another phone. A person who pitches is told which ones there are, and another kind is refused.
- **All speeds are those of today's majors:** four-seam 94.6 mph out of an average hand, sinker 93.5, cutter 89.5, splitter 86.8, changeup 86, slider 85.5, curveball 80.3. The old ones were 1 to 2 mph slower.
- **Hard contact is more spread out.** 35% of balls in play leave at 95 mph or more, where it was 30% (majors about 40%). The hardest ones leave a little flatter than those hit squarely; without that, home runs went to 1.6 a team.
- **`majors.ts` has eight more numbers**, on pitch speed, exit speed, grounders and the mix of pitches.
- **Old saves:** 59 games saved by the version before, at every kind of moment, opened and played on to the end.
- **Test teams get other players for every seed**, because who a pitcher is now decides what he throws.
- **Strategies: Power is now the one for home runs.** Aggressive hit more of them than Power (1.49 a game against 1.31), and Aggressive and Contact won 54% of their games. Now Power hits 1.47, Aggressive 1.36, Balanced 1.21, Contact 1.17 and Patient 1.10. Power also strikes out most, 10.1 times a game against 8.3 for Balanced. Each wins 50 to 51% against Balanced over 1,500 games or more, so none is the best one.
- **Saves are layout 2**, so that an app from before says "saved by a newer version" and not "damaged".
- **Left by the reviews:** starters and relievers have equally many pitches (in the majors relievers have fewer). A pitcher with only one slower pitch throws it to everybody. The teams that ship with the app hit a bit better than the majors (4.8 runs, 1.3 home runs before the last fixes), so the season check leaves them out. The recorded announcers don't say the three new names yet. A hard thrower's fastball isn't hit harder on average, because batters are late on it more often.

## The switch (2026-12-22)

- **Naftali: "Shouldn't we just use the new engine? Don't offer the old one".** Every new game runs on it. The opt-in step and the rule that Naftali watches three games first are dropped.
- **Two pull requests:** one makes it the default, one removes the old engine. The second waits until unfinished old games are carried over.
- **Rosters the old engine took are played:** gaps are filled from the bench and extra batters move to it (`engineAdapter/lineups.ts`). A team with fewer than nine hitters can't be played.
- **A steal, bunt or pinch hitter question that runs out** is skipped as before, without an error in the log. With nobody left on the bench, the pinch hitter question asks for a batting style.

## No defensive shift, and a manager's numbers from the 2026 season, 2026-12-22

Naftali asked for both: "we should remove illegal defensive shift as an option", and whether the steal percentage and the other defaults were tuned with real MLB stats. Most weren't, so everything was counted in the 2,429 games of 2026 ([Retrosheet](https://www.retrosheet.org/)). The table is in `packages/engine/docs/decisions.md`.

- **The shift is gone** from the engine, the settings and the questions. Saves and settings that have it load without it. A game that waited on the question goes on.
- **A steal is offered from 75%, up from 72%,** the point where stealing second pays off. The 72 was a number from the old game that nobody had checked. Somebody who chose another number in Decision Tuning keeps it.
- **67% for the computer stays.** It is only a floor; on top of it come outs, score, the batter and who is running.
- **Second base can be stolen with two outs,** by the computer and by a person. In the majors that is when most tries come.
- **The two quickest of a lineup do most of the running.** When everybody could run on the same number, teams with some very fast players tried twice as often as real ones.
- **Bunts:** the worst bat of the lineup bunts from the second inning, with nobody out in a close game, and the two worst from the seventh. A person is now asked when up to two ahead as well.
- **Intentional walks** come with one out too, when the next batter is much weaker.
- **Pinch hitters** come from the seventh, with or without runners, when the bat from the bench is clearly better against this pitcher. Being tired from batting doesn't count. Mostly that is the other hand, as in the majors (87%).
- **A starter with a shutout** gets 18 pitches more and not 25, because too many threw 110.
- **Left as they were, since they already fit:** when pitchers come out (the middle of the slider). The computer's batters always take on 3-0; real ones swing at 7%.

## Old games move to the new engine (December 22, 2026)

- 1:34 PM: Naftali wants only the new engine, with a script that carries unfinished games and old saves over, also when one is loaded, and a new save version. This replaces "view and export only" of 8:17 PM the day before.
- `carryOver.ts` builds the engine's game from the old `State`: score, inning, count, outs, runners, batting order, substitutions, who has left the game, pitch counts, line score and everybody's numbers. The luck starts from a seed of its own, so the next pitch is not the one the old engine would have thrown.
- **What can't be carried over**, because the old engine never wrote it down: who scored each earlier run, who made each earlier out in the field, and the text of earlier plays. The rest of the box score adds up.
- A save that doesn't say who bats or pitches stays as it is.
- Two saves of the same game become two games. Only the first to end counts in career stats.
- A save that was used in the last ten minutes doesn't move by itself, because an older version of the app may be playing it in another tab. It moves when it is opened.
- An older version of the app knows the new kind of save file by its number (3) and refuses it. In the database the games are in a collection of their own, which it doesn't touch.

## What league games still needed (December 22, 2026)

- League games tell the engine how rested each pitcher is, from the season's own record. It uses this for how well they pitch and for which reliever the computer brings in.
- Five pitchers take turns starting: everybody marked SP, then those marked SP/RP, then the others until there are five. A staff of fewer than seven keeps two for relief, so its starters are still tired most days. The team editor makes a team of five pitchers, so more of them would help there. Before, the first one started every game, or everybody marked SP/RP took turns. A season in progress with such a team does this from its next game on, and its starters are rested after about three games.
- On the new engine the computer doesn't use those who take turns in relief (`startsSoon`), as it never did with pitchers marked SP. Without that, 87% of the starts of such teams were made by a tired pitcher, because they had relieved in between. A manager can still bring them in. Today's engine still uses them in relief.
- A blown save is now "the other team caught up while this pitcher was in". The log of a game on the new engine says so. Games on today's engine, and those already counted, keep the old rule: as many runs as the lead.
- Saves go by the whole official rule: also one out with the tying run on base, at bat or on deck, or three innings with any lead. The winning pitcher gets no save or hold. The review measured that one official save in four was missing. A hold still needs a win, which is stricter than the majors.
- The list of relievers in Manager Mode says who is fresh, tired or spent. The computer always knew.
- Games outside a league that were over when the app closed, but not in the career stats yet, are counted three seconds after the next start. League games already were, when the league pages open.
- The tests of a whole season (`seasonOverlap`, `seasonFinish`) run on both engines. On the new one the longest of them play three days instead of fourteen, because its games take about half a second each.
