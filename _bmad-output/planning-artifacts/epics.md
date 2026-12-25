# Epics and stories

This is the backlog: every epic, with what each story is and when it is done. Current status lives only in [sprint-status.yaml](../implementation-artifacts/sprint-status.yaml), under the matching key, for example story 12.1 is `12-1-recorded-running`. Small leftovers from reviews are in [deferred-work.md](../implementation-artifacts/deferred-work.md).

- A story moves to `done` when its pull request is merged to `master`, or closed on purpose, which its text then says. Work merged through a batch can leave its own pull request showing as closed.
- A story can take several pull requests. "In parts" says how to cut a big one.
- Bigger work has its own requirements. Stories link to them instead of repeating them. Where there are none, "Done when" is a short summary, and the pull request has the details.
- Paused and later work stays here, and its line in the status file starts with PAUSED or LATER.
- Every unfinished story has a priority in the status file: P1 is now, P2 is next, P3 is later.
- New gameplay goes only into the new engine (epic 18). In today's engine, only crashes, lost data and wrong scores are still fixed. League rules (epic 19) are a module of their own and are built beside both, by the owner's word of 2026-12-22.
- A story number is never used twice. New stories get the next free number in their epic, so numbers don't show the order of work. 23.10 is now part of 19.12.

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

Check that every control shows a visible focus ring and isn't hidden behind another layer, and record the evidence. Cover the leagues pages, saves, the team editor and the game controls; 3D is story 15.11. The spec is older than most of them. Spec: [10-1-f8-focus-ring-audit.md](../implementation-artifacts/10-1-f8-focus-ring-audit.md).

- **Start with:** Twelve style files that define a control but no `:focus-visible` rule: UpdateBanner, AbandonSeasonButton, SavesModal, SavesPage, TeamTabBar, HitLog, Announcements, InstructionsModal, PlayerCareerPage, ReplayBar, MorePanel and UniformModel (the last three are 3D). Some may get a ring from a shared style.
- **Done when:** A table lists every screen with its result, one browser test tabs through Home, a season page and the game controls, and Escape closes each dialog.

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

Loose uniforms, scanned gloves and cleats, sewn lettering, and dirt from slides and dives.

- **Done when:** Everybody starts clean, and only what happened to a player makes them dirty (`dirt.test.ts`). Hands stay out of the body within the limits of `ownBody.test.ts`. Dirt that survives a reload is story 12.8.
- **Pull request:** [#333](https://github.com/maniator/blipit-legends/pull/333), through [#377](https://github.com/maniator/blipit-legends/pull/377)

### Story 12.4: Ballplayer habits

Gum, seeds, spitting, dugout talk and pitchers who visibly tire.

- **Done when:** Habits show in the dugout and never hide the play. Shots close enough to see gum and seeds are story 13.7.
- **Pull request:** [#326](https://github.com/maniator/blipit-legends/pull/326)

### Story 12.5: Pitching, catching and fielding movement

Natural deliveries, throws, catches and tags for righties and lefties at every position.

- **Done when:** The ball meets the hand, bat and glove (ANIM-6). Fly ball catches, stretches, tags and the crouch are posed by hand, because no free recording was found. What is left of feet sliding is in deferred-work.md.
- **Pull request:** [#332](https://github.com/maniator/blipit-legends/pull/332)

### Story 12.6: Home run, walk-off and win celebrations

Teammates celebrate home runs, slams, walk-offs and wins.

- **Done when:** Each celebration plays through and the next play starts cleanly.
- **Pull request:** [#323](https://github.com/maniator/blipit-legends/pull/323)

### Story 12.7: Restage the turn at home plate after a grand slam

The scoring runners and the batter meet past the plate without bunching up, and the high fives happen in the dugout.

- **Done when:** Nobody turns round at home on a grand slam (`celebration.test.ts`).
- **Pull request:** [#323](https://github.com/maniator/blipit-legends/pull/323)

### Story 12.8: Dirt that lasts

A reopened game loses its dirt. The numbers moved to 19.21 and 12.19.

- **Done when:** A slide's dirt is still there after a reload and after leaving 3D. No database change. Each has a test.

### Story 12.9: Left-handers wear the glove on the right hand

A left-handed reliever comes in as a right-hander (`side: "R"` in `timeline/ceremony.ts`), and `ActorPool` then keeps using that figure, so the glove sits on the throwing hand. In win lines, left-handers also slap hands with the glove. Found by reading the code.

- **Done when:** A test brings in a left-handed reliever and finds the glove on the right hand while running in and while pitching, a player who changes position keeps the correct glove hand, and left-handers shake hands without the glove.
- **Pull request:** [#455](https://github.com/maniator/blipit-legends/pull/455)

### Story 12.10: Measured batting swing

Batters swing within the range of measured adult hitters.

- **Done when:** Merged, with `batting.test.ts` passing. Bunts are not included.
- **Pull request:** [#385](https://github.com/maniator/blipit-legends/pull/385)

### Story 12.11: Nobody walks through anybody

Players keep apart at the dugout door and on a home run trot, and the catcher's sign hand goes over the thigh.

- **Done when:** Merged with their guard tests passing.
- **Pull requests:** [#378](https://github.com/maniator/blipit-legends/pull/378), [#381](https://github.com/maniator/blipit-legends/pull/381), through [#384](https://github.com/maniator/blipit-legends/pull/384); [#392](https://github.com/maniator/blipit-legends/pull/392) for several substitutions in a row at Fast speed

### Story 12.12: Slides, dives and umpire signals

- **Pull requests:** [#369](https://github.com/maniator/blipit-legends/pull/369), [#353](https://github.com/maniator/blipit-legends/pull/353)

### Story 12.13: Hands, hips and grip look right

The owner on 2026-12-22: "The hands holding the bat look unnatural with fingers all over the place", and hands still clip through hips, gloves and bats. Later that day: "Still broken finger look", about a batter's free hand.

- **Done when:** Fingers wrap the handle in every stance, for left and right-handed batters, and the ball sits in the pitcher's fingers. An empty hand hangs relaxed. A test fails when a wrist bends past its limit. Over 20 full games, no hand, glove or bat goes deeper into a body than the limits in `ownBody.test.ts`. The owner has seen a new close-up of the stance they sent.
- **Pull requests:** [#391](https://github.com/maniator/blipit-legends/pull/391), merged: a hand closes only on a ball that is there. [#397](https://github.com/maniator/blipit-legends/pull/397), merged: the wrists and the bat's way round the body. [#388](https://github.com/maniator/blipit-legends/pull/388), merged: the hips. [#446](https://github.com/maniator/blipit-legends/pull/446), merged: the fingers and helmets

### Story 12.14: A catcher's mitt that looks like one

Up close, the mitt looks like a lump, and there is a gap at the shin guard.

- **Depends on:** the fingers of 12.13, because they change the same hands
- **Done when:** A close-up of the catcher receiving a pitch, by day and at night, shows a mitt with a pocket and webbing that the ball lands in. No gap shows at the shin guards in the crouch. The hand stays inside the mitt.
- **Pull request:** [#467](https://github.com/maniator/blipit-legends/pull/467)

### Story 12.15: Feet follow the leg in slides and dives

The owner on 2026-12-22, about the clip of the slides from [#369](https://github.com/maniator/blipit-legends/pull/369): "First and last slide look like their feet broke". In the headfirst slide the feet bent up to 74°, where an ankle stops at around 40°, and in the hook the trailing foot was twisted about 105°.

- **Done when:** Tests over whole games keep every foot in every slide and dive within what an ankle can do. The owner has seen the feet close up.
- **Pull request:** [#406](https://github.com/maniator/blipit-legends/pull/406)

### Story 12.16: Nobody overlaps in ordinary plays

12.11 covered the dugout door and the home run trot. In three measured games, people still walked through or stood inside each other 90 times: in the dugout, during pitching changes, at the bases and at the plate.

- **Done when:** The whole-game test in `timeline/keepApart.test.ts` passes: nobody stays inside anybody else, and there are at most two brief brushes in a game.
- **Pull request:** [#402](https://github.com/maniator/blipit-legends/pull/402)

### Story 12.17: Players built like athletes

The owner on 2026-12-22: "why do all the players have such large chests and wide hips?" The batting stance has its own fix (12.13). This is about every player, in every pose: how much comes from the body, and how much from the loose clothes around it.

- **Depends on:** the hips of 12.13, because both change the same shapes
- **Done when:** Chest, waist, hip and thigh widths are measured against photos of real major leaguers, body and clothes apart. Most players look lean and athletic, and a shortstop, a catcher and a slugger differ clearly. A fresh reviewer has compared standing, walking and batting players with real photos. The owner has seen a line-up before and after.
- **Pull request:** [#434](https://github.com/maniator/blipit-legends/pull/434)

### Story 12.18: The ear guard faces the pitcher

The owner on 2026-12-22: "need to fix left helmet, no? The ear guard on the wrong side". The game picked the side from the hand a player throws with, so everyone who bats left and throws right had it on the wrong ear.

- **Done when:** Tests find the guard on the ear toward the pitcher for batters, players on deck, pinch hitters and switch hitters, and runners keep the helmet they batted in. The team letter isn't mirrored.
- **Pull request:** [#446](https://github.com/maniator/blipit-legends/pull/446)

### Story 12.19: Names on the coaches' shirts

The owner on 2026-12-22: "do the coaches have names? They seem to be the only people without names on shirts."

- **Done when:** Each team's manager and coaches have names and numbers that stay the same from game to game, on their shirts in the club's lettering. No two people on a team, coaches included, wear the same number, checked by a test.
- **Pull request:** [#416](https://github.com/maniator/blipit-legends/pull/416)

### Story 12.20: Dives, catches at the wall and tag-ups

In eight full games, 3D showed every diving catch and diving stop the game made as an ordinary one, and nine easy catches as dives. A catch with the back against the wall doesn't exist, and a runner tagging up is easy to miss.

- **Done when:** Tests over whole games find the same dives, missed dives and leaps in 3D as in the game, and no others. There is a full-stretch dive, a catch against the wall and a jump at the wall. The runner tagging up and the throw are in the picture. The owner has seen a clip of all three.
- **Pull request:** [#447](https://github.com/maniator/blipit-legends/pull/447)

### Story 12.26: Pitchers and fielders move like the professionals

Pitching, throwing and catching throws in 3D were compared frame by frame with openly licensed film of professional pitchers. Nothing from the film is in the game.

- **Done when:** The ball leaves the pitcher's hand near the major league average of 1.8 meters above the field. The first baseman runs to the bag, turns to the throw and stretches only then, the same whether the runner will be safe or out. Fielders and the catcher follow through on a throw. No result changes.
- **Pull request:** [#488](https://github.com/gumlark/blipit-legends/pull/488)

### Story 12.27: Nobody vanishes between innings

The owner saw players vanish, pop up or jump between innings.

- **Done when:** Fielders, hitters and base coaches come and go through the clubhouse doorway in the dugout, one after the other. When a faster game skips ahead, it does so only behind a cut to another picture. `comingAndGoing` tests it.
- **Pull request:** [#490](https://github.com/gumlark/blipit-legends/pull/490)

### Story 12.28: More reactions to a hit by pitch

The owner on 2026-12-22: "Hit by pitch should have more reactions?"

- **Done when:** A hitter who gets hit takes it in one of nine ways, depending on where the ball gets him, how hard, his temper and the moment. The same game always looks the same, and no result changes.
- **Depends on:** 18.6, for the place that the engine recorded
- **Pull request:** [#505](https://github.com/gumlark/blipit-legends/pull/505)

### Story 12.29: The ball flies and is held like a real one

The owner on 2026-12-22 asked for the proper hand grip for every pitch type, and for real gravity and air resistance on pitches, hits, catches and throws from base to base.

- **Done when:** Each of the seven pitches is held as in reference photos. The ball in 3D slows down in the air, falls and bends as a real one does, from the hand to the glove, and never changes where or when the engine says that it arrives. The owner has seen a video.
- **In parts:** 3D first, from the numbers the new engine has now. Speed lost on the way to the plate and on throws comes into the engine's own record after 18.18.

### Story 12.30: Every pitcher has a form of his own

The owner on 2026-12-22 asked for pitchers who don't all throw alike, and said "Yes!" to the plan.

- **Done when:** Pitchers differ in windup, arm slot and follow-through, and each keeps his own form in every game. It is only a look: the engine's pitches don't change. The owner has seen a clip with several forms side by side before the rest is built.

### Story 12.31: Runners stay on their base

The owner on 2026-12-22 saw a runner stand past second base on a double, while a fielder there had the ball (seed 1enoqpm, bottom of the 7th). Only the 3D picture was wrong.

- **Done when:** Nobody stands off a base while a fielder there has the ball, unless he is getting back or being tagged. A test checks it over whole games, the reported play among them.

### Story 12.21: The league mark on every uniform

The owner asked on 2026-12-22 for the BlipIt mark on every player, the way real players wear a league logo.

- **Done when:** Every player, coach and base runner wears it on the right sleeve, at the back of the cap and at the back of the batting helmet, clear on light and dark team colors, by day and at night. The front of caps and helmets and the left sleeve stay free for the team's own logo (21.10). It is our own drawing, and the extra download is written in the pull request.
- **Pull request:** [#427](https://github.com/maniator/blipit-legends/pull/427)

### Story 12.22: Baseball pants that look sewn

The pants looked crumpled between the legs, and a first try at smoothing them looked molded.

- **Done when:** The legs meet at a seam, folds are soft, and the shoes stay under the hem, standing, pitching, running and in the crouch, by day and at night. `gear.test.ts` measures it.
- **Pull request:** [#482](https://github.com/maniator/blipit-legends/pull/482)

### Story 12.23: A look that is a player's own for good

A look was worked out from who else is on the team, so a roster change could give a player another face, and a new team changed nearly everything. The owner on 2026-12-22: "We need to make them static", and it has to be saved on the device. A screen to create a character is a later story (23.15).

- **Done when:** Each player's face, beard, height, build and kit are saved with the player. They stay the same after a roster change, a new team, other ratings, and an export and import. Players from before keep the look they had, checked on a recorded database. Teammates don't share a face while there are enough faces.
- **Pull request:** [#508](https://github.com/maniator/blipit-legends/pull/508)

### Story 12.24: Catchers who give signs

The owner on 2026-12-22: "the catcher is giving no hand signals".

- **Done when:** The catcher gives finger signs from the crouch that match the pitch that comes. The pitcher nods, or now and then shakes one off. With a runner on second there is a longer sequence. The game is not slowed down, and faster speeds may skip it. The owner has seen a clip.
- **Pull request:** [#516](https://github.com/maniator/blipit-legends/pull/516)

### Story 12.25: A run that looks like a sprint

The owner on 2026-12-22 about the run: "Much better than before, but still doesn't look like running 100%", and "When the batter throws the bat and then runs, somehow his arm gains a second elbow". On 2026-12-23 about the first clip: "We got the running down pat, but now the arms look absolutely terrible. I'm not sure why the elbows are going all the way up to the top of the shoulders."

- **Done when:** Starts are low and quick, arms pump without straightening, elbows stay well below the shoulders, no step jolts or skids, and the forearm is never wrung as the bat drops. Tests over whole games measure each. The owner has seen a clip beside the recorded runner. Left: the surge at the end of a steal, and the turn at first.
- **Pull request:** [#509](https://github.com/maniator/blipit-legends/pull/509)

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

Night games were too dark on Low, the setting many phones get. An earlier batch had already fixed it. Filmed on `master` on 2026-12-22, faces in the same night play are about 12% darker on Low than on High and easy to see, so this is closed without a pull request of its own.

- **Done when:** Filmed at night on Low, faces can be made out.
- **Left:** a test for the light level, in deferred-work.md.

### Story 13.6: See every slide, and the big screen after home runs

- **Done when:** Merged, the last slide of every batted ball except double plays is in the picture (`telecast.test.ts`), and the new shots have been watched once at normal speed.
- **Pull request:** [#382](https://github.com/maniator/blipit-legends/pull/382)

### Story 13.7: Closer shots of faces, habits and warm-ups

Gum, tired pitchers, talk at the dugout rail and warm-ups are built, but the cameras rarely show them.

- **Depends on:** 13.6
- **Done when:** In three filmed games, each of these can be recognized at least once at Realistic speed on an upright phone. No shot hints at a result, and there are no more cuts per play than before.

### Story 13.8: Relievers in the bullpen

The owner on 2026-12-22, from the seat by the bullpen: "no one is in it? Where did the new pitcher even come from?" Nobody is ever drawn there, and a new pitcher appears on the outfield grass in front of the fence. The mounds are flat brick slabs and the bench is a row of bricks. This is also all that keeps MGR-2 open.

- **Done when:** Relievers sit on the bench in both bullpens, and one gets up to throw when the pitcher tires or a change is coming. The pitcher who comes in is the one who warmed up, or one of the men on the bench after a sudden change, and he comes out through the bullpen gate. Tests cover all of it. Mounds are dirt and the bench is a bench. Warming up never gives away a manager's decision before it is made. The view from a seat stays at 30 frames a second or better on the phone from story 15.7. The owner has a clip from that seat.
- **Pull request:** [#449](https://github.com/maniator/blipit-legends/pull/449)

### Story 13.9: Photo booth for 3D changes

About eight fixed pictures without a game, posted before and after on pull requests that change how 3D looks. The owner said yes on 2026-12-21.

- **Done when:** A pull request that touches `renderer/` gets both sets as a comment. It fails only when something doesn't load or a picture is blank. No reference pictures are stored.
- **Pull request:** [#423](https://github.com/maniator/blipit-legends/pull/423)

### Story 13.10: Second television test

Epics 12 and 13 promise "could be real", and only a comparison with real television checks that. The first one, on 2026-12-21, compared a full inning with open baseball photos and said "not yet", before the new light, bodies, uniforms and cameras.

- **Depends on:** 12.13 and 13.6
- **Done when:** The comparison is repeated on `master`, the list of what still gives 3D away is ranked, each item on it is a story, and the owner has watched half an inning on a phone and half an inning on a large screen.

### Story 13.11: The crowd never gives a play away

With two outs and two strikes, the hit cheer can start about 4 seconds before the result, and the "anticipate" sound plays too often. Both are at the end of `directBuildUp` in `packages/broadcast/src/timeline/direction.ts`.

- **Done when:** Over 200 games, no cheer starts before its result is shown, checked by a test. The build-up sound plays only in tense spots.

### Story 13.12: Fans you can sit next to

Fans were made to be seen from far away, and from a stadium seat (14.3) they are right beside you. The owner on 2026-12-22, on an Android phone held upright, from the upper deck and behind home plate:

- Seats cut through legs, and fans sit sunk into their seats and lean back at odd angles
- Cap brims, sunglasses and a shirt come apart in pieces
- Phones lie on a flat, open palm, and hands hover above laps and armrests
- A clap where the hands pass each other and never meet
- Faces look flat, and one head fills most of the view
- "Is that triplets?": the same woman in the same clothes three times. The whole crowd is made from 17 people

- **Depends on:** 13.13 goes first
- **Done when:** From every seat you can pick, on an upright phone, no fan goes through a seat, caps, glasses and clothes are whole, hands close around what they hold, rest on something or meet in a clap, nearby heads look round, nobody's head blocks the field, and no two fans within ten seats of yours are the same person in the same clothes. The extra drawing and download are measured and written in the pull request. The owner has before and after pictures from the same seats.
- **Pull request:** [#459](https://github.com/maniator/blipit-legends/pull/459)

### Story 13.13: The big screen stays smooth from a seat

The owner on 2026-12-22: "watching the big screen from a seat makes everything choppy". About every fifth frame draws the whole park twice, the second time for the live picture on the screen.

- **Done when:** The pull request gives the drawing cost of a frame before and after. The big screen may update less often, but your own view never waits for it. The owner confirms on their phone that it is smooth, because it can't be measured in the cloud.
- **Pull request:** [#407](https://github.com/maniator/blipit-legends/pull/407)

### Story 13.14: See the game through a player's or umpire's eyes

The owner on 2026-12-22: "any way to have per player view and a per umpire view?" A third way to be inside the park, beside the seat: the picture from the head of anybody on the field.

- **Done when:** The viewer picks a position, a base runner, an umpire or one player by name under "Watch from". The view follows the play without giving away what comes next, never shows the inside of a head or cap, and stays steady enough to watch (measured in `renderer/eyes/eyes.test.ts`), with a still picture for people who asked for less motion. The viewer can't turn or zoom it, and is told why and offered a seat (the owner on 2026-12-24: "They don't have four eyes, so they should always be looking where they need to"). A player who is replaced hands over to the new one, and somebody on the bench is seen from the dugout. Every manager decision works. The owner confirms on their phone that it is smooth and comfortable, because neither can be measured in the cloud.
- **Pull request:** [#422](https://github.com/maniator/blipit-legends/pull/422)

### Story 13.15: Railings wherever a fan could fall

The owner on 2026-12-22, with a circle round the bare stepped side of the left-field bleachers: "how are people ok with no railing in places like where I circled?" Only the fronts of the upper deck, bleachers and porch had a rail.

- **Done when:** Every deck has a rail at its front, unless a wall or the net is there, along each open side and beside the dugouts, and the aisles have handrails. A test drops a line over every edge of every section. The favorite seats keep a clear view of the bases, the plate and the outfield, and the front row behind a bullpen still sees its mounds.
- **Pull request:** [#415](https://github.com/maniator/blipit-legends/pull/415)

### Story 13.16: A seat of your own, and binoculars

The owner on 2026-12-22: "am I sitting inside of a person somehow??" and "how am I able to zoom in? Do I have telescopic eyeballs?"

- **Depends on:** 13.13 goes first
- **Done when:** A test over every seat you can pick, not a sample, finds that seat empty, and no body, arm or hair comes through it, also when people stand, clap or walk past. By eye you can only lean in a little. To see closer you raise binoculars, with a round frame and a slight sway, or none with reduced motion. The binoculars are a proposal: the owner sees them before they go in.
- **Pull request:** [#459](https://github.com/maniator/blipit-legends/pull/459)

### Story 13.17: The station logo on replays, like real TV

The owner on 2026-12-22: "the logo etc should show on replays etc like a real TV station would do, no?"

- **Depends on:** 13.6 and the new logo (21.7)
- **Done when:** The logo sweeps across the picture into and out of a replay, with the same wipe the highlights use (20.1). A small, see-through one stays in a corner, clear of the score box at every screen size. Both are on TV only, not from a seat or on radio. Reduced motion gets a plain cut, and the sweep doesn't slow the picture on a computer.
- **Pull request:** [#442](https://github.com/maniator/blipit-legends/pull/442)

### Story 13.18: Full dugouts in replays

The owner: "In the instant replays the dugout is empty!!" The people in the dugouts and bullpens were there only for some of the cameras.

- **Done when:** The dugouts and bullpens have their people in every picture: live, in replays, in highlights and in the introductions.
- **Pull request:** [#501](https://github.com/gumlark/blipit-legends/pull/501)

### Story 13.19: A real baseball

The ball was a plain white sphere that glowed.

- **Done when:** Up close it is leather with one raised seam and red stitches, and you can see it spin. From far away it can still be followed on a phone. Its size and path stay the same, and nothing more is downloaded.
- **Pull request:** [#507](https://github.com/gumlark/blipit-legends/pull/507)

### Story 13.20: Signs around the park

The owner on 2026-12-22 wanted signs in the ballpark.

- **Done when:** Signs for Verticopolis and Gumlark, and "Your ad could be here" with an address, stand on the outfield wall, beside the first-base dugout and behind home plate. The board behind the plate changes every half inning, and a replay keeps the sign that the play had. Nothing extra is downloaded.
- **Pull request:** [#522](https://github.com/gumlark/blipit-legends/pull/522)

### Story 13.21: Ads that move on the big screen

The owner on 2026-12-22 asked for animated ads on the big screen, to go with the spoken commercials.

- **Done when:** Each commercial has a picture of about ten seconds on the big screen, in time with the words. It gives way to replays, the score and the game. The owner has seen one from a stadium seat with sound first.
- **Depends on:** 14.20

## Epic 14: Broadcast presentation and ways to watch

Everything around the play: graphics, announcers, breaks and where you watch from.

### Story 14.1: Opening, line score, due up and career graphics

Title card, lineups, line score, due up and career numbers.

- **Done when:** Lineup names are not cut off on upright tablets.
- **Pull requests:** [#325](https://github.com/maniator/blipit-legends/pull/325), [#394](https://github.com/maniator/blipit-legends/pull/394) ("FINAL/10" no longer touches the score on phones)

### Story 14.2: Warm-ups between innings

Warm-up throws and the ball round the horn.

- **Done when:** The break never delays the next pitch at any speed.
- **Pull request:** [#328](https://github.com/maniator/blipit-legends/pull/328)

### Story 14.3: Stadium seat and radio

Pick a seat and watch from it, or listen without the 3D picture.

- **Done when:** The seat view works on an upright phone, and dugouts are not empty from a seat (`bench.test.ts`).
- **Pull request:** [#317](https://github.com/maniator/blipit-legends/pull/317)

### Story 14.4: Recorded TV announcers

Recorded voices from the first 3D game, a starter set up to 5 MB (VOICE-4).

- **Done when:** The starter set is recorded, credited as AI and downloads only for people who use it.
- **Pull request:** [#305](https://github.com/maniator/blipit-legends/pull/305)

### Story 14.5: Radio announcer and name recordings

Television knows the names: players, teams, cities, scores, hits, strikeouts and men on base. Home runs, doubles, triples and outs by name are being recorded with 14.12. Left after that: the radio announcer's own set. Until then, radio plays the television recordings.

- **Depends on:** 14.12
- **Done when:** Home runs, doubles, triples and outs use the name for every last name the game makes up (`coverage.test.ts`). Radio plays its own announcer for a whole game. Unknown names use a description such as "the shortstop". The owner has the promised clip of recorded names and teams in real calls, and a radio sample.
- **Pull requests:** [#357](https://github.com/maniator/blipit-legends/pull/357), [#362](https://github.com/maniator/blipit-legends/pull/362), [#364](https://github.com/maniator/blipit-legends/pull/364), [#375](https://github.com/maniator/blipit-legends/pull/375)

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

Pitches already land where the engine says ([#354](https://github.com/maniator/blipit-legends/pull/354)). Since 17.3, hits also go in the engine's direction and to its fielder; the distance is still made up for the picture (`timeline/battedBall.ts`). Left: check that against the engine's record, each umpire's name in 3D and a steady look.

- **Done when:** The ball crosses the plate and lands where the engine says, checked by tests. The plate umpire's name shows once before the first pitch, and the same umpire has the same face and build in every game, checked by a test. The code reads typed play events only, so that the new engine can feed it (18.6).

### Story 14.10: Team colors in 3D

3D uniforms use the colors picked in the team editor, with a preview from the editor.

- **Done when:** A picked pair shows in the game, and a road team that looks alike changes its colors.
- **Pull request:** [#359](https://github.com/maniator/blipit-legends/pull/359)

### Story 14.11: Close pitches with the strike zone

The owner asked on 2026-12-22 for replays of called third strikes and other close pitches, "or what the announcers think is close": the zone and the pitch coming in, while the announcers discuss whether it was a strike, like on TV. This replaces the small box with a dot for each pitch.

- **Done when:** On the new engine, a close pitch shows the zone over the live picture for a moment after the call, and the big ones get a slow replay with the zone. The announcers say what they thought before the picture shows it, and can be wrong. What is drawn and said always matches the engine's record, checked by tests, and nothing gives a call away early. The same game has the same talk, and the game itself never changes. A manager's decision comes before a replay, any press ends one, and the replay setting turns them off. Every line is recorded in the announcers' own voices.

### Story 14.12: Announcers who sound like people

The owner picked a new voice for Josie on 2026-12-22 (sample 19). Of the emotion in sample 20 they said: "Sounds good to me for now. We can always tune more later". So the full recording has started, for both announcers in that style. Later that day the owner replaced Josie with Jim Calder, a friendly younger man, also with a computer-made voice.

- **Done when:** All of the partner's lines are recorded in Jim's voice, and his and Josie's are never mixed in a game. No call ends in a cut-off sound: about 250 of the first 1,383 recordings did. Walt's big calls are recorded with the new emotion, and his calls by name for 99 last names. The words and pitch of every recording are checked. The owner has an inning to listen to. Both voices are free and credited as AI.
- **Pull requests:** [#429](https://github.com/maniator/blipit-legends/pull/429), [#517](https://github.com/maniator/blipit-legends/pull/517)

### Story 14.13: Music like a real ballpark

The owner asked on 2026-12-22 for more realistic music everywhere, and approved each sample that day:

- **Main theme**, the same tune with a full orchestra, on every page outside a game: in, with [#395](https://github.com/maniator/blipit-legends/pull/395)
- **Organ** played the way a person would, **TV break music**, and **walk-up songs** where each home batter keeps their own: in, with [#408](https://github.com/maniator/blipit-legends/pull/408)

The recorded claps and cheers stay as they are. The regular game is 21.5 and 21.6.

- **Done when:** The approved music is in the game. TV and radio have the break music, and a stadium seat doesn't. Every piece is original or openly licensed, with its source and license in `docs/broadcast/assets.md`, and works offline.
- **Pull request:** [#395](https://github.com/maniator/blipit-legends/pull/395)

### Story 14.14: A pregame with starters, lineups and warm-ups

The owner asked on 2026-12-22 for the starting pitchers and lineups to be introduced on television and radio, by the announcers and on the screen, "prior to playing ball", and for "starting pitcher warmups and team warmups". The running order is in, with the cards, the pictures and the announcers' words. Both teams loosen up in it first, with [#432](https://github.com/gumlark/blipit-legends/pull/432). To follow in their own pull requests: the recordings of those words, and the starters in the bullpens.

- **Done when:** Before the first pitch of a new game, both starters and both batting orders with positions are introduced on the screen and aloud, on television and on radio. The warm-ups are the picture behind it. One tap skips it all and never the first pitch. Manager moves still work during it, and a game that was already introduced, or has had a pitch, never replays it. Brisk shows the orders without reading them, Fast shows only the starters, and a stadium seat gets a short version.
- **Pull request:** [#426](https://github.com/maniator/blipit-legends/pull/426)

### Story 14.15: Radio plays on with the phone locked

The owner on 2026-12-22: "radio sounds stop when I leave the app or when I lock the phone". This is on Android, with the recorded announcers. The game's sound never tells the phone that it is media, so the phone silences it.

- **Done when:** Radio goes on with the screen locked and in other apps, until the game ends or it is paused, with play, pause and the score on the lock screen. A manager decision still waits as long as it does today, and the lock screen says so. It stops for a phone call and carries on afterwards. The owner has tried it on their phone, because a test browser can't lock one.
- **Pull requests:** [#412](https://github.com/maniator/blipit-legends/pull/412), and [#453](https://github.com/maniator/blipit-legends/pull/453) for games you continue. The owner on 2026-12-22, on their Android phone: "Radio continues now"

### Story 14.16: A tap shows or hides the controls

The owner on 2026-12-22: "tap on the 3d screen should hide icons like on YouTube etc, no?" Today a tap only shows them, and they fade by themselves after about four seconds.

- **Done when:** A tap on the picture shows the controls and the next one hides them, on TV, from a seat and with the free camera, tested at phone sizes. Dragging to look around doesn't count as a tap. The score stays. A waiting manager decision or an open panel never disappears, and a tap on a button only presses it. Keyboard and screen reader users still reach everything.
- **Pull request:** [#411](https://github.com/maniator/blipit-legends/pull/411)

### Story 14.17: Hear the field from your seat

The owner on 2026-12-22: "I should be able to hear things on the field as well if I'm in the upper deck in left or right field with no TV or radio on, right?"

- **Depends on:** the music of 14.13, by the same thread
- **Done when:** From a seat you hear the bat, the ball in the mitt, the umpire and players calling, quieter and later the farther away you sit, under the crowd around you, with the stadium announcer and organ from the speakers. Behind home plate and in the upper deck sound clearly different, and it follows a change of seat. The owner has heard a clip from both.
- **Pull request:** [#414](https://github.com/maniator/blipit-legends/pull/414)

### Story 14.18: Fielders who call for the ball

14.17 brought the bat, the mitt, the slides and the umpire to your seat. Fielders are still silent: nobody calls "I got it!" under a fly ball.

- **Done when:** The owner has approved a sample first. Fielders call for fly balls that more than one of them could catch, and the one who calls is the one who catches it. You hear it from where you sit, and on TV. It never gives a play away. Voices are free and credited as AI.
- **Pull request:** [#440](https://github.com/maniator/blipit-legends/pull/440)

### Story 14.19: The small window opens by itself

The owner on 2026-12-22, about how YouTube opens a small window when you switch tabs in Chrome: "if we can as well".

- **Done when:** In Chrome and Edge on a computer, leaving the tab during a 3D game on TV opens the small window by itself, once the browser allows it for the site. The TV sound counts as media for the browser, as radio already does. Browsers without it keep today's button.

### Story 14.20: Joke commercials between innings

The owner on 2026-12-22: Walt and Jim read joke commercials for made-up sponsors, Verticopolis and Gumlark.

- **Done when:** About two are heard in a game, never the same one twice, on TV, radio and in Classic. In a stadium seat without announcers they come over the park's loudspeakers. None play at Fast or in the seventh-inning stretch, and skipping cuts them off. Only the games that play them download them.
- **Pull request:** [#522](https://github.com/gumlark/blipit-legends/pull/522)

### Story 14.21: A sponsored play of the game

The owner on 2026-12-22 wanted a "Play of the game" with a made-up sponsor.

- **Done when:** After the final out, the biggest play of the game comes back as a replay with the sponsor's name, and one press skips it. It never plays before the result is shown. The owner has seen a picture first.
- **Depends on:** 13.21

### Story 14.22: Promos for shows that do not exist

The owner on 2026-12-22 wanted the announcers to promote made-up TV and radio shows, "8 Eastern 5 Pacific".

- **Done when:** About six recorded promos share the breaks with the commercials of 14.20, under the same rules. No real show or station is named. The owner has read the scripts before they are recorded.
- **Depends on:** 14.20

### Story 14.23: Small promos in the corner of the TV picture

The owner on 2026-12-22, as on real television: a small promo for a made-up show now and then in a corner.

- **Done when:** In the TV view, a small promo shows for a moment in a quiet spell. It never covers the ball, the score, a decision or the controls, also on a phone, and it doesn't show on radio or from a seat. The owner has seen pictures first.
- **Depends on:** 14.22 for the shows, and 13.21

### Story 14.24: The weather on the title card and the big screen

The owner on 2026-12-22 wanted to see the weather at the start of a game.

- **Done when:** The opening title card and the big screen show the weather that the game is played in, the same as in the stats under the picture. The owner has seen pictures first.

### Story 14.25: More to hear in the stadium seat between innings

From the owner's wish of 2026-12-22 for a livelier park between innings.

- **Done when:** From a stadium seat, breaks have more shows and the park calls for noise at big moments. The owner has heard a clip first. It stops when the game goes on.
- **Depends on:** 14.20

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
- **Pull request:** [#318](https://github.com/maniator/blipit-legends/pull/318). Everything in it is on `master`, so it can be closed

### Story 15.5: 3D usage reports

Anonymous reports of how 3D is used and how it runs.

- **Done when:** Merged.
- **Pull request:** [#314](https://github.com/maniator/blipit-legends/pull/314)

### Story 15.6: Smooth on a computer

Small pauses of 100 to 146 ms at inning breaks, cause unknown. Building the park also blocks the page for 1.3 to 4.3 s behind the loading bar. Both numbers are older than the new faces, uniforms and movement, so measure again first.

- **Done when:** On the Windows PC (RTX 3060, High), a complete game has no frame over 100 ms after the first pitch, and the loading bar never stands still for more than 1 s. The dated numbers are in the PERF-3 row of docs/broadcast/requirements.md.

### Story 15.7: Check on real devices

Needs a person with the device. One line each, with device, browser, date and result:

1. The installed app on an Android phone, in 3D and Classic
2. Frame rate on that phone, from TV and from a seat: 30 a second or better
3. Safari on an iPhone
4. Firefox
5. A screen reader through one managed at-bat
6. Sound on real speakers
7. One season game in 3D from start to finish
8. Radio through a phone call (14.15). That it plays on is already confirmed
9. The big screen from a stadium seat (13.13)

- **Passes when:** The game finishes with no error, no missing sound and no control out of reach.
- **Done when:** All nine are written under PERF-3 and A11Y-1 in docs/broadcast/requirements.md, and each failure has a story or a line in deferred-work.md.

### Story 15.8: 94% test coverage of the 3D code

TEST-1 asked for 94%. The last measurement, on 2026-12-21, was about 86%, and nothing stops it from falling: only the whole app has a limit.

- **Done when:** Coverage of `packages/broadcast/src` is measured again and written in the TEST-1 row. Then it reaches 94% of lines with tests that check behavior, and its Vitest configuration has a limit for that folder.

### Story 15.9: 3D browser tests that can be trusted

The 3D check isn't required, so failures reach `master` unseen: it failed on three finished runs in a row on 2026-12-22. The main checks failed on two. [#377](https://github.com/maniator/blipit-legends/pull/377), merged since, carries fixes for both. The ten Manager Mode tests that failed after that are fixed with [#403](https://github.com/maniator/blipit-legends/pull/403).

- **Depends on:** 22.3, for a check that always reports
- **Done when:** Ten finished runs in a row on `master` pass. Then the 3D check becomes required.

### Story 15.10: Whole app on phones (MOB-2)

Every screen, Classic included, at 360x640, 640x360, 390x844 and tablet size. The requirements call this a must, and nobody has started it. It needs no real device.

- **Done when:** Each page in `src/router.tsx` has a result for each size, nothing is cut off or out of reach, touch targets are at least 44 px, and each problem is a story or a line in deferred-work.md.

### Story 15.11: Keyboard, contrast and reduced motion in 3D (A11Y-1)

- **Done when:** A managed half inning can be played with the keyboard alone, focus is never lost when a panel closes, text over the picture has 4.5:1 contrast by day and at night, and reduced motion has a browser test.

## Epic 16: Regular game fixes

Fixes for today's engine. Only crashes, lost data and wrong scores are still fixed here, and other gameplay goes into epic 18. What a fix here protects must also hold on the new engine, so it goes on the list in the [new engine PRD](new-engine/prd.md).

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
- **Pull request:** [#320](https://github.com/maniator/blipit-legends/pull/320), merged through [#373](https://github.com/maniator/blipit-legends/pull/373)

### Story 16.7: Games stuck on Unknown Team

Games reopen with their teams after a reload or an early save.

- **Done when:** No dead "Unknown Team" row is left in Saves.
- **Pull request:** [#350](https://github.com/maniator/blipit-legends/pull/350), which replaced [#336](https://github.com/maniator/blipit-legends/pull/336)

### Story 16.8: Readable pinch hitter list on phones

- **Done when:** The list is readable and its buttons can be reached at 360x640.
- **Pull request:** [#344](https://github.com/maniator/blipit-legends/pull/344)

### Story 16.9: Called third strikes as rare as in the majors

About a quarter of strikeouts should be looking.

- **Done when:** Over 1,000 games of the custom test teams, 22% to 28% of strikeouts are looking, and strikeouts and walks stay at 20% to 24% and 7.5% to 9.5% of plate appearances. Starter teams are not covered; the new engine fixes those (18.2).
- **Pull request:** [#330](https://github.com/maniator/blipit-legends/pull/330), through [#384](https://github.com/maniator/blipit-legends/pull/384)

### Story 16.10: Skipped season games are really played

Games you skip are simulated instead of given a random score.

- **Done when:** A skipped game's box score adds up to its score. Its career stats count once, even when it is interrupted or played twice. An abandoned season gets no late result and no late stats.
- **Pull request:** [#379](https://github.com/maniator/blipit-legends/pull/379), through [#384](https://github.com/maniator/blipit-legends/pull/384)

### Story 16.11: Season teams can't be lost

Two ways to lose teams: deleting a team that is in an active season, and generating teams again from the same seed, which deletes the old ones. The second also covers "already exists" errors when creating a season.

- **Done when:** Neither loses a team, each with a test.
- **Pull request:** [#358](https://github.com/maniator/blipit-legends/pull/358)

### Story 16.12: Decision countdown problems

A manager decision can run out while the substitution panel covers it, and a waiting decision squashes the scoreboard.

- **Done when:** The clock stops while the game is paused or the decision is covered or scrolled away, and the scoreboard keeps its size on phones.
- **Pull requests:** [#348](https://github.com/maniator/blipit-legends/pull/348), [#344](https://github.com/maniator/blipit-legends/pull/344)

### Story 16.13: Game start and finish reports

Anonymous reports when games start and finish.

- **Done when:** Merged.
- **Pull request:** [#337](https://github.com/maniator/blipit-legends/pull/337)

### Story 16.14: Every league game you leave is kept

Only the last league game you left was kept, and opening another one threw the first away without a word. A save made during a league game went on as an exhibition game, so its result never counted.

- **Done when:** You can leave several league games and go on with each. A save of a league game goes on in its season, and says that it is a copy once the game or its season is over. Nothing is replaced or simulated over without asking. Each has a test.
- **Pull request:** [#401](https://github.com/maniator/blipit-legends/pull/401)

### Story 16.15: A reload brings you back to the same pitch

The owner on 2026-12-22: the notice for a new version asked them to reload in the middle of a 3D game, and the game went back at least one batter and a pitching change.

- **Done when:** After that reload, and any other, the game is on the pitch where it was, in Classic and 3D, exhibition and league, with an open manager decision still open. Each has a test.
- **Also to try:** letting the notice wait for a break or the end of the game.
- **Pull request:** [#417](https://github.com/maniator/blipit-legends/pull/417)

### Story 16.16: A first visit starts with two different teams

On a first visit, "Play Ball!" could stay gray, because both sides had the same team until you picked another.

- **Done when:** The home side moves to the second starter team as soon as it arrives, unless you already picked. A test lets the teams arrive one at a time.
- **Pull request:** [#439](https://github.com/maniator/blipit-legends/pull/439)

### Story 16.17: The home screen still offers your game after a reload

After a reload, the button to go on with a saved exhibition game was gone from the home screen, and only "Load Saved Game" led back. Reported by the owner on 2026-12-22.

- **Done when:** "Resume Current Game" is there after a reload whenever an unfinished game can go on, and opens that game. It stays away for games that are over or deleted.
- **Pull request:** [#437](https://github.com/maniator/blipit-legends/pull/437)

### Story 16.18: The game says when the device is full

The owner on 2026-12-22: "we need to inform a user if there is no more space on device for something, ya? And we need to track it". Until then a save that didn't fit was only written to the browser's console.

- **Done when:** The game, every other page and 3D in full screen say what wasn't saved, and stop once it is. "Free up space" removes downloads that BlipIt can do without. PostHog counts what didn't fit (`storage_full`), once per kind and page load. All of it is tried on a disk that is really full.
- **Found on the way:** With nothing left at all, Chrome erases everything the site has saved, and then lets it save again. The game notices and says so; it can't prevent it. A game started on a full device was never saved, even with room later; now it keeps trying.
- **Not possible:** A warning beforehand. Browsers don't say how much space is left.
- **Pull request:** [#515](https://github.com/gumlark/blipit-legends/pull/515)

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

- **Done when:** Over 1,000 games, every rate in `ballInPlayRates.test.ts` is in its band.
- **Pull request:** [#331](https://github.com/maniator/blipit-legends/pull/331), through [#384](https://github.com/maniator/blipit-legends/pull/384)

### Story 17.4: Ball and strike challenges

Umpires miss some calls, and each team can challenge two, kept when won. The owner on 2026-12-21: "We can do that much later after the new engine is settled". It gets built fresh on the new engine. On 2026-12-22 the owner agreed to close [#313](https://github.com/maniator/blipit-legends/pull/313), which was made for the old one, and to keep the feature for later.

What #313 worked out (last commit [`bb3cf5bc`](https://github.com/gumlark/blipit-legends/commit/bb3cf5bc23419602c8548b0dc016d0772b7df6a8), its branch is deleted):

- **Missed calls:** about 7% of called pitches, 5% to 9% depending on the umpire, and called strikes more often than called balls.
- **Challenges:** two for each team, kept when won, and one more in an extra inning for a team that has none left. The computer challenges for teams nobody manages.
- **The question:** "Called strike 3. Challenge it?", only for a call against your team that looks close or wrong. A switch turns challenges off. The call is held until the answer, never applied and undone, and replacing its batter or pitcher settles it first.
- **Measured on the old engine:** 4.2 challenges a game with 54% won, and slightly more walks and runs. On the new engine it has to be tuned again.
- **Later:** challenges on outs at the bases.

- **Depends on:** 18.7
- **Done when:** You are asked only on calls that look close. With every call accepted, the game plays exactly as without challenges. A missed call puts the pitch on the other side of the zone's edge. 3D shows the review and the umpire's habits.

### Story 17.5: Challenges on outs at the bases

Challenge safe and out calls.

- **Depends on:** 17.4
- **Done when:** An overturned out puts runners, runs and the inning back correctly, tested with a third out, a run on the play and a walk-off.

## Epic 18: New game engine

Replace today's engine with one where every player decides for themselves, with all of Manager Mode kept. Requirements: [new engine PRD](new-engine/prd.md); FR, NFR and item numbers below are its. Its list "Fixes that must carry over" is the only copy of that list; add new ones there. Order: 18.2 to 18.5, then 18.8 to 18.16 and 18.6, then 18.18 and last 18.7.

### Story 18.1: Core and referee

Seats, steps, randomness, events and rules, in `packages/engine`.

- **Done when:** 1,000 games finish with books that add up, a game goes on exactly after a save at any step, and a scripted person fills every seat (FR-1 to FR-5, FR-15, FR-37).
- **Pull request:** [#338](https://github.com/maniator/blipit-legends/pull/338)

### Story 18.2: Pitch, swing and call

- **Done when:** Over 1,000 games each, average, starter, generated and strong teams are inside the PRD's ranges for strikeouts, looking, walks, called strikes and pitches per batter; umpires stay within 1 point of their own miss rate; no strategy wins more than 54%; hitters swing at more strikes than balls at every count; early and late swings pull the ball and push it the other way (FR-6 to FR-9; carry-over lines of 312, 315 and 330, and line 2 of 320).
- **Depends on:** 18.1
- **Pull request:** [#376](https://github.com/maniator/blipit-legends/pull/376)

### Story 18.3: Ball, fielders and runners

Real ball flight, walls, dives, relays, foul pop-ups, bunts, and runners thrown out going for an extra base.

- **Done when:** `rates.test.ts` passes with `ENGINE_GAMES=1000`, every play ends, each scene in `fielding.test.ts` passes, and a fast and a slow runner reach the same base at different times, in the order of their speed ratings, over 1,000 tries (FR-3, FR-4, FR-10, FR-12, FR-14; carry-over lines of 331 marked piece 3). Rates on real swings are 18.12.
- **Depends on:** 18.1
- **Pull request:** [#380](https://github.com/maniator/blipit-legends/pull/380)

### Story 18.4: Manager Mode and today's screens

Exhibition games on the new engine behind the hidden switch `_newEngine`.

- **Done when:** Items 1 to 27, 29 to 39 and pinch runners pass, no order is lost in 10,000 games, and the browser project `new-engine` is green (FR-16, FR-17, FR-18 without closing the app, FR-20, FR-21, FR-23; every carry-over line marked piece 4). Item 28 passes for pausing on phones; its saves part, and items 40 to 42, belong to 18.8 to 18.10.
- **Depends on:** 18.1
- **Pull request:** [#374](https://github.com/maniator/blipit-legends/pull/374)

### Story 18.5: A place to store games of the new engine

Two new collections, one save per pitch, one tab per game. Not used by a screen yet.

- **Done when:** Whole games stored at every pitch and reopened end with the same box score; a full device never stops a game (FR-24, FR-26 and FR-33 at the storage level, FR-28 for the box score, NFR-3 for size).
- **Pull request:** [#383](https://github.com/maniator/blipit-legends/pull/383)

### Story 18.8: Save, resume and count exhibition games

Connects 18.5 to the screens: auto-save, Saves page, resume after a reload, career stats.

- **Done when:** The tests listed as `NEEDS_SAVES` in `playwright.config.ts` run on the new engine and pass; 1,000 of 1,000 games continue exactly when closed anywhere, prompt open included; stats are stored once with engine version 2; items 28 (saves), 40 and 41 pass; a second tab is told the game is open elsewhere; the three save slots are shared by both engines with the warning before a fourth; a whole game at Instant speed leaves the error log empty; the browser is asked to keep the data (FR-18, FR-24, FR-26, FR-28, FR-33; carry-over 320 lines 6, 8 and 11, 350 lines 1 and 3, 358). After closing and reopening the app, Home offers Resume for an unfinished game and opens it at the same point.
- **In parts:** save and resume, with the Saves page and Home; stats counted once; second tab, save slots and a full device
- **Depends on:** 18.4, 18.5
- **Pull request:** [#450](https://github.com/maniator/blipit-legends/pull/450)

### Story 18.9: Skipped season games on the new engine

Swaps only the part that plays one game. The settling written for 16.10 (`settleSeason`) stays. This is step 4, "settling", of the [league PRD](league-module/prd.md), so it also brings LG-6 to LG-9.

- **Done when:** A day stopped after every single write and reopened matches an uninterrupted one (FR-29); 200 skipped seasons each end with one champion and 56 games played (FR-30); season and career numbers are counted from stat rows only, and one that wasn't recorded shows "–" (LG-6 to LG-9); a game reads the season's own copy of a team, so editing the live team changes nothing; skipped games send nothing to sound or announcers; games run one at a time in a background worker, and the page doesn't freeze; the computer brings in the rested of two equal relievers; ten-inning results say so (carry-over lines "Skipped league games", "Game review of skipped games", 320 lines 3, 4, 5, 7 and 12, and the editor's rule on fielding in the stat cap; item 42).
- **In parts:** play one skipped game in a worker; settling and recovery; season numbers
- **Depends on:** 18.3, 18.5, and the league package (19.11)
- **Pull request:** [#460](https://github.com/maniator/blipit-legends/pull/460)

### Story 18.10: Watched and managed season games on the new engine

- **Done when:** FR-36 passes from all three ways back; FR-30 passes with watched, managed and skipped games mixed; a skipped and a watched game leave the same records (FR-27); season totals add up over 100 seasons (FR-31); a game abandoned in the seventh inning never counts (LG-15); a second tab can only look, and offers "Play here instead" (LG-16); two league games left halfway both resume; "Save current game" can't make a copy that counts its stats twice; a league game keeps its seed and season link after a reload; the clean-up of stuck games never touches it; watched games tire pitchers; the `@league` browser tests run on the new engine (FR-16 item 28 for watched games, item 42).
- **Depends on:** 18.8 and 18.9
- **Pull request:** [#460](https://github.com/maniator/blipit-legends/pull/460)

### Story 18.11: Real gloves, weather and errors reach the new engine

[#374](https://github.com/maniator/blipit-legends/pull/374) hands over the Fielding rating and the weather. Left are hitters' condition, pitchers' rest, and the proof that each one counts.

- **Done when:** The editor's Fielding rating arrives as (rating - 60) / 3; the seed's weather goes into the setup; the errors column and weather line show on new-engine games; fielders at 100 win about 58% and at 0 about 41%, within 3 points, through the adapter; hitters' condition and pitchers' rest are passed; for each rating, 1,000 identical plays with only that rating changed move the result the right way (FR-11, FR-23; carry-over 331 lines 2 and 5).
- **Depends on:** 18.3, 18.4
- **Pull request:** [#479](https://github.com/maniator/blipit-legends/pull/479)

### Story 18.12: Tune the whole engine to MLB averages

The rates of 18.2 and 18.3 were measured apart: 18.2 without the new fielders, 18.3 with made-up batted balls. Now measure them together. Runners also start to choose their own leads (FR-10), because steals can't be tuned without them.

Starters on generated league teams also stay in too long. In 5,000 games on today's engine they average 7.4 innings and 105 pitches, and 20% of them reach 10 strikeouts. The majors are near 5.25 innings and 5%, figures still to be checked at their source. The main cause is the generator, which gives starters 72 to 90 stamina where the tuning teams have 60. Too few walks add to it. Today's engine isn't tuned for this; the new one hasn't been measured.

Scores are too close as well. Over all 12,148 major league games from 2021 to 2025 (Retrosheet), 28.4% were won by one run, 27.9% by five or more, and 13.2% were shutouts. The new engine, over 758 games on the code of 18.3, had 33.5%, 20.2% and 13.3%.

- **Done when:** Each number in the table under "How real it must be" was read at its source page, with the date noted; 10,000 games between average teams are inside every row; shutouts, blowouts and one-run games have rows in that table too, with a source; stock, starter, generated and strong teams each keep strikeouts and walks in range; innings per start and the share of starts with 10 or more strikeouts have rows too, and generated league teams are inside them; steals are offered to the teams that ship, and each 5-point band with 5,000 tries succeeds within 2 points of its forecast (FR-19).
- **In parts:** check the source numbers, which can start today; pitch and contact; how long starters last, right after 18.3; fielding; leads, running and steals. Lock each before the next
- **Depends on:** 18.3, 18.4, 18.11
- **Pull request:** [#441](https://github.com/maniator/blipit-legends/pull/441)
- **Also:** [#479](https://github.com/maniator/blipit-legends/pull/479)

### Story 18.13: Proof at full size

Checks run small on every change. This runs them at the PRD's sizes, on demand.

- **Done when:** One command or manual workflow runs, and a report in the pull request shows: FR-1 and FR-3 over 10,000 games, FR-13 over 10,000 choices for every kind of brain, FR-17 over 10,000, FR-25 at 2,000 of 2,000, 94% coverage of the engine (NFR-4), and 100 games byte for byte equal in Chromium, Firefox and WebKit.
- **Depends on:** 18.12

### Story 18.14: Speed on a real phone

- **Done when:** A page behind the hidden switch times one play, one save, a day of 4 games and a season of 56, and its numbers from a named mid-range phone meet NFR-1 and NFR-2 and are written in the decision log. A first run right after 18.4 may miss the targets; it only has to show how far off we are.
- **First finding, 2026-12-22, before #479:** On a server, a skipped league game takes about 0.6 seconds, against almost nothing on today's engine, so a 16-team season would take five minutes. Half of it is one sum about steals. The aim is 0.15 seconds or less. After #479 a whole game takes about 0.09 seconds on the test machine.
- **Depends on:** 18.4 for the first run, 18.9 and 18.12 for the final one
- **Pull request:** [#479](https://github.com/maniator/blipit-legends/pull/479)

### Story 18.15: Old saves stay readable

- **Done when:** Real saves from today's engine are listed, show teams, score, inning and play list, and export, with today's engine code not loaded, and none is changed (FR-35). Unfinished games are carried over where that is possible, as the owner asked on 2026-12-22, and a notice says beforehand which ones will be view only. An unfinished league game that can't be carried over starts again on the new engine.
- **Depends on:** 18.8, 18.10
- **Pull request:** [#474](https://github.com/maniator/blipit-legends/pull/474)

### Story 18.16: Tell sound, announcers and score when a play is shown

The two channels "happened" and "shown" from the PRD, "Passing events around the app", used by Classic; 3D joins in 18.6.

- **Done when:** On new-engine games, sound, announcers, score and the next prompt follow "shown" and never come before the picture; analytics follow "happened"; a listener that throws is logged and the rest go on; a screen opened mid-game gets no old events.
- **Depends on:** 18.4

### Story 18.6: 3D draws the engine's own plays

Includes a track for the pitch before contact and for the home run trot, and the plays today's play events can't say: runners out between bases, dropped third strikes, wild pitches, hit batters.

- **Done when:** Over 200 games there is no difference between events and picture; catches, throws and tags land on the recorded moment; turning 3D off changes no result (FR-22). In 3D, sound, announcers, score and prompts follow "shown", and if 3D fails the game still goes on. The 3D code reads no play result from today's state for these games.
- **In parts:** pitches, swings and fouls; batted balls, fielders, throws and the trot; the rare plays: runners out at home or between bases, dropped third strikes, wild pitches, home runs taken away, and errors by the fielder who made them
- **Depends on:** 18.3, 18.4, 18.16
- **Pull request:** [#456](https://github.com/maniator/blipit-legends/pull/456)

### Story 18.18: The new engine becomes the default

The owner on 2026-12-22: "Shouldn't we just use the new engine? Don't offer the old one". So there is no setting to choose an engine, and story 18.17, which planned one, is dropped. It isn't merged before 18.6, 18.8, 18.9 and 18.10 are in, full games test clean, and the owner has been told what happens to unfinished games (18.15).

- **Done when:** Every new game is on the new engine, watched, managed and skipped, also offline after one visit. Every lineup today's game accepts can be played, one without a catcher included. Every line of FR-1 to FR-37 passes, height aside. The same 100 games come out alike in Chrome, Firefox and Safari, and 50 complete games finish on phone, tablet and desktop sizes. Every row of 18.12 and 18.14 passes on that build. The saved format has a version step for every later change. `baseball-rules-delta.md` and the help pages describe the new rules.
- **Depends on:** 18.6, 18.8 to 18.16
- **Pull request:** [#506](https://github.com/maniator/blipit-legends/pull/506)

### Story 18.7: Remove the old engine

Last story of the epic, right after 18.18.

- **Done when:** The owner has been told what happens to unfinished games (18.15); every carry-over line has a passing test (challenges excepted, they come after version 1); no open bug loses data or a manager function; 18.15 is live (the backup of 19.13 can follow, because old saves stay as they are); `saves` and `events` open only to view old saves; `gameplay/context` no longer simulates; bundle and tests build without it.
- **Depends on:** 18.18

### Story 18.19: Finer running, fielding and scoring

LATER. Leftovers of 18.2 and 18.3: height changes reach (FR-11), a pitcher covering home on a wild pitch, slow rollers, a double given when the throw went elsewhere, no save for a reliever who gets the last outs of a small lead, throws to first, pitchers with their own mix of pitches.

- **Done when:** Each has a scene, and 18.12's ranges still hold.
- **Depends on:** 18.12, and 23.4 for height

### Story 18.20: Home runs taken away at the wall

Outfielders in the new engine run to the fence and leap for a ball that would clear it.

- **Done when:** They leap only for balls they can't catch standing, runners are ready for either result, and the finished play says so, for the play-by-play and 3D.
- **Pull request:** [#441](https://github.com/maniator/blipit-legends/pull/441)

### Story 18.21: Checked swings, foul tips and kinds of fouls

The owner asked on 2026-12-22. The new engine records no checked swings or foul tips, and most fouls are only "a foul".

- **Done when:** A batter can start a swing and hold up, and the umpire rules on it. A foul tip the catcher holds is a strike and the ball stays live. Every foul says what kind it was and where it went. How often each happens is measured against major league seasons, and strikeouts and walks stay in range. Saves made earlier still open, and a batter told to take never swings.

### Story 18.22: The owner watches a full game on the new engine

A link that turns the new engine on for one phone, and one that turns it off, so that it can be judged before anyone else gets it (18.18).

- **Done when:** The owner can play an exhibition game to the end that way, in 3D and Classic, and sees for each pitch what the batter saw, where they aimed, how early or late they were, and what came of it. `?engine=new` and `?engine=today` switch it on and off and leave a clean address. The card never tells more than the picture has shown, and nothing changes for anybody else.
- **Pull request:** [#452](https://github.com/maniator/blipit-legends/pull/452)

### Story 18.23: How hard each pitch was

The owner asked on 2026-12-22 to "also display pitch speeds". The new engine throws every pitch at a speed of its own; today's engine doesn't, and shows none.

- **Done when:** After every pitch its speed and kind, like "94 mph Fastball", stand in the 3D score box and next to the count in Classic and Manager Mode, with the engine's own number and name. In 3D that is from the moment the ball gets to the plate, never with a hint of the outcome. It stays inside the score box on phones, clear of the play. Games on today's engine show nothing.
- **Depends on:** 18.3, 18.4
- **Pull request:** [#471](https://github.com/maniator/blipit-legends/pull/471)

### Story 18.24: Seven kinds of pitches, and speed that comes back off the bat

The owner wanted a faster pitch to come off the bat harder, and more kinds of pitches, close to major league numbers.

- **Done when:** Sinker, cutter and splitter join the four kinds there were. Every pitcher has three to six of them that stay his. The play-by-play, 3D and the announcers' script name them. Older saves still open, and the check against the majors passes.
- **Pull request:** [#502](https://github.com/gumlark/blipit-legends/pull/502)

### Story 18.25: Real rundowns

The owner on 2026-12-22: "Ya a rundown would be cool too." Today a runner who is caught between bases is chased once, with one throw at most.

- **Done when:** A rundown can have several throws back and forth, ends in an out, a safe return or an error, and is about as common as in the majors. The play-by-play and the scorer's numbers name every fielder who threw. 3D draws it as the engine recorded it, with the movement work. 18.12's ranges still hold.
- **Depends on:** 18.7 and 18.12

## Epic 19: Teams, saves, leagues and stats

Seasons you can trust, then playoffs, injuries, trades and carry-over. Requirements: the [league PRD](league-module/prd.md), approved by the owner on 2026-12-21; LG numbers below are its. It replaces the order of versions 2 to 4 in `league-mode-distillate/`. Release 1 is stories 19.9 to 19.15 with 16.10, 18.9 and 18.10, and 19.2 is its final check. The storage package, backup and new-season rules (19.12, 19.13, 19.15) no longer have to be finished before the switch to the new engine (18.18), because old saves stay as they are. Order: 19.11, 18.9, 19.12, 19.13, 19.15, with the others beside them. Beside those, since 2026-12-22: 19.27, the home games and ties of 19.15, 19.3 and 19.4. Stories 19.4 to 19.8 are whole releases; split each once its requirements are written.

### Story 19.1: Review the league requirements

- **Done when:** The owner approves the plan. Approved 2026-12-21.
- **Pull request:** [#341](https://github.com/maniator/blipit-legends/pull/341)

### Story 19.2: A season you can trust

The final check of release 1. Its safety net, recorded results of today's leagues and saves, is in ([#356](https://github.com/maniator/blipit-legends/pull/356)).

- **Depends on:** 18.9, 18.10 and 19.9 to 19.15
- **Done when:** 200 seasons, stopped after every single write, end the same as ones never stopped. Backup, clear and restore gives the same data. It all works offline (LG-N6).

### Story 19.3: The final

Release 2 of the PRD: LG-22 to LG-25, and the playoff part of LG-7.

The owner on 2026-12-22: "Build all of it now", in parallel with the new engine, because leagues are a module of their own. So it starts from `master` and goes live with today's engine, for new seasons only. League code never knows which engine played a game. Until tired pitchers pitch worse (18.11), only rested starters can be chosen.

- **Depends on:** the tie-breaks and the ruleset version of 19.15, which come before it
- **Done when:** 200 seasons each end with one champion who won exactly two games of the final. Playoff games stay out of the standings, and older seasons keep their champion. You can choose your starter and see their rest, a final game can be left and resumed, and a finished season's page shows champion, standings and leaders. The leaders come with the redrawn finished season page (pull request 444); the story stays open until both are in.
- **Left for later:** the game itself doesn't say yet that it is the final (a line in the play-by-play, the 3D title card).
- **Pull request:** [#458](https://github.com/maniator/blipit-legends/pull/458)

### Story 19.4: Bigger leagues and full playoffs

Release 3 of the PRD. Its numbered requirements come first. It needs two database upgrades. Started on 2026-12-22, in small parts, each with its requirement in the PRD first: 28 and 42 games for eight teams, a four-team playoff with the bracket page, 16 teams in two leagues of two divisions, then playoffs in both leagues.

- **Depends on:** nothing for more games and 16 teams; 19.3 for the playoffs; 19.13 (backup) before a database upgrade
- **Done when:** Every team plays exactly the games of its season (28, 42 or 60), half of them at home. Every bracket finishes, ties included. Leaders appear in under a second on a mid-range phone (LG-N4).
- **Pull request:** [#469](https://github.com/maniator/blipit-legends/pull/469)

### Story 19.5: Your roster matters

Release 4 of the PRD. Its numbered requirements come first.

- **Depends on:** 19.4
- **Done when:** Healthy regulars start 90% to 94% of games and catchers 75% to 80%. Opening roster plus moves always equals today's roster.

### Story 19.6: Trades

Release 5 of the PRD. Its numbered requirements come first.

- **Depends on:** 19.5
- **Also:** the leagues page says "Coming later: trades and injuries." (the owner, 2026-12-22). Take trades out of it with this story, and injuries once they are in.
- **Done when:** Over 200 seasons with trades, every roster keeps its legal size and positions, a trade never changes anyone's rest, and none lands after the deadline. A traded player keeps their number if it's free on the new team, by the rule of 19.21 (`shirtNumbersAfterMoves` in `packages/league/src/teams/shirtNumbers.ts`).

### Story 19.7: Years instead of single seasons

Release 6 of the PRD. Its numbered requirements come first.

- **Depends on:** 19.6
- **Done when:** One shared seed gives the same season on two devices with the same version, and archiving changes no career.

### Story 19.8: League plans waiting on a condition

Release 8 of the PRD. Each part has its own condition:

- 24 teams with 120 games: when 1,440 games fit the agreed time and size on a phone
- Managing every team: after 19.5 and 19.6
- Minor leagues: after 19.5 and 19.7

**Done when:** Each has its own requirements once its condition is met.

### Story 19.9: Teams keep their history

LG-1 to LG-4. A team in an active season is already safe (16.11). Today, deleting a team after its season leaves the season pointing at nothing, and a generated team whose players you edited can be used again as if it were new.

- **Depends on:** 19.11. Refusing a season with a missing team is in (22.4).
- **Done when:** A team that has played can be hidden and brought back but not erased. An edited generated team is never reused. A season doesn't start with a missing, doubled or too short team.

### Story 19.10: Finding your way in leagues

LG-26 and LG-27, what is left of League v1. "View teams" opens all teams instead of that season's, and the editor says a team is locked only after you press Save.

- **Done when:** "View teams" opens that season's teams. Cards of locked teams show a lock, and Edit says why before you type. Generated teams show "Auto". The last 11px text, in the season setup page, is 12px. Going back from a player to the team page returns to the player that was tapped, not to the top. League pages don't say "not found" or "no games" before they have looked: the hub, season, schedule and setup pages move to `useStoredRecords`.

### Story 19.11: League package

Move teams, stats and season rules into `@blipit/league`, with no change in behavior (LG-N1, LG-N3, LG-N5).

- **Done when:** The recorded results of 200 seeds match byte for byte, the import check fails on database, clock or screen code, and coverage is 94%.
- **Pull request:** [#396](https://github.com/maniator/blipit-legends/pull/396)

### Story 19.12: Storage package

Everything saved goes through `@blipit/storage` (LG-21, LG-N2). Loading all teams with one query instead of one per team comes along (item 1 of [perf-big-o-audit.md](../../docs/future-tasks/perf-big-o-audit.md), the only one still worth doing). Don't move the code for old saves. So it is prepared now and merged after old games have been carried over and the old engine is gone.

- **Depends on:** 18.9, and before it is merged 18.15 and 18.7
- **Done when:** Only this package imports the database library, and real old databases with odd rows added all open. When one table's upgrade fails, the others still open (FR-32). The recorded results of 200 seeds still match, and coverage is 94%.

### Story 19.13: Backup and restore

LG-17, LG-18 and the engine's FR-34. A restore replaces everything on the device.

- **Depends on:** 19.12
- **Done when:** Back up mid-season, clear, restore, and the season ends the same as one never moved. Before a restore, you are offered a file of what is there now. A damaged or newer file changes nothing, and a restore cut short leaves the old data or the new, never a mix.

### Story 19.14: Share one team, game or season

LG-19 and LG-20. Today's season import, which no screen uses yet, loses the link to the champion.

- **Depends on:** 19.13
- **Done when:** Each row of the PRD's import table has a test, and every id in an imported season leads to a record.

### Story 19.15: New-season rules

LG-5 and LG-10 to LG-14: starters rotate, relievers rest, home games are even, ties are settled, and with the designated hitter off the pitcher bats. The new version of the team generator also brings more city and team names and fixes "Twirllers"; today's list can't change, because seeds depend on it. Seasons of 16 teams have those names already (generator version 4, 19.29), so seasons of eight get them here, in version 5. The setup no longer asks about the designated hitter, because the answer did nothing (19.26). Bring it back here as one small checkbox, on by default, not as a page of its own.

- **In parts:** even home games (rules version 2); ties by the games between the teams (rules version 3); starters and rest; designated hitter; the new team generator
- **Depends on:** 18.9 and 18.12 for rest and pitchers who bat, because rest is tuned on real pitch counts. Even home games and ties can start: they come first, before 19.3
- **Done when:** 1,000 seasons never run out of pitchers, every team has 6 or 8 home games, and two and three-team ties each have a test. In a new season with the designated hitter off, pitchers bat in watched and skipped games. A season saved halfway finishes with its old rules.

### Story 19.16: Season health in usage reports

The PRD measures "no season ends stuck" and how many started seasons get finished. The app reports neither.

- **Done when:** Starting, finishing and abandoning a season each send one report. Opening a season that is stuck, has no champion or doesn't add up sends one too. No names or ids.

### Story 19.17: A league player's stats, one tap from the team

The owner on 2026-12-22: "From clicking on a team in a league, why cant I click player to see stats?" The team page only printed the names.

- **Done when:** Every name on a league team's page opens that player, with this season's stats first and the career one tap away. Back returns to the page the reader came from. It also works for a player without games and for a deleted team. With a mouse the rows stay close together ("their seems to be a large amount of spacing btw lines"); on a touch screen they are tall enough for a thumb.

### Story 19.18: A page for every finished league game

The owner on 2026-12-22: "how do I see a game breakdown from the league history page?" and "on wider screen shouldn't I see the full team names?" A finished score in the schedule opened nothing, and a phone held sideways still showed three-letter names.

- **Done when:** Every finished game in the schedule opens its own page, with runs by inning, batting and pitching for both teams, and the winning and losing pitcher. For older skipped games, where only the score was saved, the page says so. Player names open the page of 19.17. The schedule shows full team names wherever they fit. The results on a team's page open the same pages, with full names too ("why cant I click to see the individual game stats?").
- **Left for the new engine:** errors, the order in which substitutes came in, and saves, which today's records don't have (18.9 and 18.10)

### Story 19.19: Team salaries and a payroll limit

The first half of "Contracts", release 7 of the PRD. The owner asked on 2026-12-22 whether salaries and free agency are planned. They are for later, and the exact rules and numbers get their own round with the owner first.

- **Depends on:** 19.6, 19.7
- **Done when:** The PRD has its numbered requirements. Over 200 seasons, every player has a salary, and no signing or trade puts a team over the limit.

### Story 19.20: Free agency between seasons

The second half of "Contracts", release 7 of the PRD. A player whose contract ends can sign with another team between seasons. Each league keeps its own free agents, so two leagues never sign the same player. Today's players without a team belong to the whole device, and may at most be offered when a league starts.

- **Depends on:** 19.7, 19.19
- **Done when:** The PRD has its numbered requirements. Over 200 leagues of several seasons, nobody is on two teams, every roster keeps its legal size and positions, and no other league or custom team changes.

### Story 19.21: Every player has a number of their own

Numbers were made up for the 3D picture, so teammates could share one. The owner on 2026-12-22, asked whether to choose them: "Sure! Make them random for existing teams etc and save to DB in next load".

- **Done when:** Every player has a saved number that nobody else on the team wears. Existing teams get theirs the next time the app loads, safe when interrupted or open in two tabs, and players who have one keep it. You can change it in the team editor, which says so when it's taken. Lineups, stats and 3D show it, and season results stay the same. One rule covers every way to join a team: the number stays if it's free there, otherwise the newcomer gets a new one. Tested on recorded databases.
- **Pull request:** [#448](https://github.com/maniator/blipit-legends/pull/448)

### Story 19.25: The Balanced end of the parity slider is balanced

Pushed all the way to Balanced, the slider in the league setup made teams less even than in the middle.

- **Done when:** It goes one way, from lopsided to balanced, and its label says what you get. Tests cover the edges of each range.
- **Pull request:** [#420](https://github.com/maniator/blipit-legends/pull/420)

### Story 19.23: A finished season worth looking back on

The owner on 2026-12-22 wanted the page of a finished season to be exciting, and liked the first pictures.

- **Done when:** It opens with the champion in the team's colors, and shows the title race, the season's leaders, the standings, the best games and past champions of that league. It says plainly how a tie for first was decided. "Play season 2" (19.27) sits there. Deleted teams still show by name.
- **Pull request:** [#444](https://github.com/maniator/blipit-legends/pull/444)

### Story 19.22: Simulate one game from the schedule

The owner on 2026-12-22, about the schedule: "shouldn't every game have a watch or simulate button? Why only watch?" Games could only be simulated from the season page, a whole day at a time.

- **Done when:** Every unfinished game of the current day has a Simulate button next to Watch, also the managed team's game. It plays only that game and shows its score in the same row. A game that was left partway is played again only after a question. The last game of a day opens the next day, and the last game of the season crowns the champion. Later days stay closed, because each game decides who is rested for the next.
- **Pull request:** [#419](https://github.com/maniator/blipit-legends/pull/419)

### Story 19.26: Manage a team in a generated season

The owner on 2026-12-22: "why when I created a complete autogenerated season could I not manage a team?" The setup said they could pick later, and no screen offered it. About the designated hitter page: "shouldn't we remove this page from the wizard?" Nothing in the game read that choice.

- **Done when:** The last step of the setup lists every team of the season, the generated ones by the names they will get, and asks which to manage, or nobody. A running season without a managed team can pick one on its page, once, and keeps it after a reload. The designated hitter page is gone, and every season is saved with the designated hitter on.
- **Pull request:** [#430](https://github.com/maniator/blipit-legends/pull/430)

### Story 19.27: Play the next season of a league

The owner on 2026-12-22: "there doesn't seem to be a way to play season 2 with the same league currently?" The start of 19.7, without new rules or a database upgrade.

- **Done when:** A finished season has a "Play season 2" button. It starts a season with the same teams, their rosters as they are now, the same managed team and a new schedule. The seasons of a league know each other, so its page can list past champions. An abandoned season doesn't use up its number, two taps or two tabs start one season, and a deleted team is named instead of leaving a gap.
- **Pull request:** [#436](https://github.com/maniator/blipit-legends/pull/436)

### Story 19.28: Skipping games is quick

The owner on 2026-12-22 asked for longer seasons now, which are too slow to skip as things were: on a 4-core server a 16-team, 60-game season took two minutes, a day at a time. Nearly all of that is saving and reading, not playing.

- **Done when:** Recording a result reads the season's games once, and every result, standing and stat is the same as before. A player can play a week, or play to the end, and sees how far it is. Stop ends it after the game being played, and what was played stays. Closing the app halfway loses nothing.
- **Not in this story:** Stored totals per player, which need a database upgrade and so come after the backup (19.13).
- **Pull request:** [#443](https://github.com/maniator/blipit-legends/pull/443)

### Story 19.30: Longer seasons for eight teams

The owner on 2026-12-22: "when will we have full seasons with playoffs etc?", then "Build all of it now". Part of 19.4, taken forward.

- **Done when:** A new season can have 14, 28 or 42 games for each team. With 28 and 42, every team hosts exactly half and meets every other team equally often. All pages count the days of the season's own length, and the schedule has a link to the current day.
- **Pull request:** [#451](https://github.com/maniator/blipit-legends/pull/451)

### Story 19.29: Sixteen teams in two leagues

The owner on 2026-12-22: "when will we have full seasons with playoffs etc?", then "Build all of it now". Part of 19.4, taken forward. Its playoffs, LG-34 and LG-35 of the league PRD, are the part of 19.4 that comes after it.

- **Done when:** A new season can have 16 teams with 60 games each, 30 of them at home, in two leagues of two divisions of four. A team plays 12 games against each division rival and 6 against each team of the other division. The season page has a table for each division, and the next season keeps the divisions. Generated teams never share a city, nickname or abbreviation within a season, and seasons of eight teams come out as before.
- **Pull request:** [#457](https://github.com/maniator/blipit-legends/pull/457)

### Story 19.33: Set up the divisions yourself

The owner on 2026-12-22: "shouldn't we allow for users to set up divisions themselves after team creation? (Theoretically)". Before this, a 16-team season always drew its divisions at random.

- **Done when:** The setup of a 16-team season has a step in which you can swap teams between divisions, rename the two leagues and four divisions, or draw again. The random draw is the starting point, so you can also leave it alone. Every division keeps four teams, two leagues or two divisions of the same league can't share a name, and the schedule is made from the divisions you chose. Once the season is created they are fixed. The next season keeps teams and names. It works by touch and by keyboard.
- **Not in this story:** changing divisions between seasons.
- **Depends on:** 19.29
- **Pull request:** [#473](https://github.com/maniator/blipit-legends/pull/473)

### Story 19.35: Several leagues at once

The owner on 2026-12-22: "We need to allow for multiple leagues happening at once", "the same teams can't go in both leagues", "we should have a way to see all leagues currently in play", and about the leagues page while a season runs: it "looks like crap". Before this, only one season could be active in the whole app.

- **Done when:** You can start a league while others play. A team plays in one league at a time: the setup shows which league a team is in, and neither a new league, the next season nor an import can take it. Between seasons a team is free, and "Play season 2" names a team that has joined another league. The leagues page has a card for every league in play, with its day, standings, next games or open playoff series, and lists the leagues between seasons. After an abandoned season, both pages say that it is over, and from season 2 on they offer to start that season over, from day 1. The home page says how many leagues are in play. Buttons and setup say "league" where a new league is meant.
- **Not in this story:** trades between leagues, mergers, and starting an abandoned first season over (a new league does the same).
- **Pull request:** [#513](https://github.com/maniator/blipit-legends/pull/513)

### Story 19.39: A way to your leagues from the home page

The owner on 2026-12-22: "There's no way to view leagues from the homepage. You can click on the current league and then press back in the top corner that gets you to the leagues page, but it's kind of weird and awkward."

- **Done when:** While one league is in play, the home page's league card has its name, its day, "Continue" and a "View Leagues" button for the leagues page. With several, it has a row for each, up to three, with the one played last on top, also when its game was left halfway, and "View Leagues" says how many are in play when there are more. Between seasons, "View Leagues" stands under "Start a League". Before the first league there is one button, since the leagues page is where a first league starts. Back on a league returns to the page it was opened from, home or leagues, also after a look at its schedule, a team or a game.
- **Why rows:** the owner asked "But what does continue continue if two leagues are running at once?" and wanted UX reviewers and new players to choose. All of them chose rows by name over "Continue", "Continue Harbor League" and a single button to the leagues page.
- **Depends on:** 19.35
- **Pull request:** [#503](https://github.com/maniator/blipit-legends/pull/503)

### Story 19.40: See who made errors

The owner on 2026-12-22, watching in 3D: "There was an error, how do I see that stat?"

- **Done when:** In 3D, the stats under the picture start with the score by inning, with runs, hits and errors, and the weather. Under each team's batting stats, a line names the fielders who made errors, with a number for more than one, and there is no line without errors. New league box scores have the same line. A last half inning that the home team didn't need shows an X, not a 0. Nothing is shown before the play is over on screen.
- **Not in this story:** errors in career stats, and the names for league games that finished before it.

### Story 19.41: Each game has its own time of day

The owner on 2026-12-22: the time of day should belong to the game, not to a setting ("Perfect" to this plan).

- **Done when:** A league's schedule says when each game is played, an exhibition game asks before the start, and the setting is gone. A saved game keeps its time, and older saves and leagues open with a sensible one. 3D, the title card and the schedule agree. The owner has seen pictures first.

### Story 19.32: More player names

A player's feedback, passed on by the owner on 2026-12-22: "widen the naming pool a bit, at least with the last names of players". League teams drew from 23 last names, so one league had about 12 players with the same one.

- **Done when:** New teams never have the same last name twice, and teams made together use every last name once before one comes back. Nobody is called Adam Adams or like a famous player. League and single teams share one list, of names that the recorded announcers know. First names go from 68 to 245. Saved teams keep their names.
- **Then:** 201 more last names, for 300 in all. Each comes in with its recordings, in batches, with the announcers' work (Epic 14).

### Story 19.34: The empty champion banner starts the next season

The owner on 2026-12-22, about "Who's next?" on the leagues page: it "looks like a cta", but a tap did nothing. And about the 16 teams: "Divisions drawn at random every season? Or does it stay in season 2 onwards?"

- **Done when:** A tap on the banner starts that league's next season, as "Play season 2" (19.27) does, and it names the league when the banners are of several. It isn't there when no season can follow. The setup says that divisions are drawn once and kept.
- **Pull request:** [#468](https://github.com/maniator/blipit-legends/pull/468)

### Story 19.36: Trades between leagues

A later idea of the owner's from 2026-12-22, once several leagues can run at once: "Eventually we might want cross league trades etc, but we can put that in the back burner along with mergers etc". Nobody builds it yet. This is about separate leagues, each with its own seasons. Trades inside one league, also a 16-team one, are 19.6.

- **The owner decides first:** when two leagues can trade, since they can be at different points of their seasons, and whether both have to agree to it.
- **To work out:** what happens to the player's stats, rest and shirt number, and later to their salary and contract (19.19, 19.20).
- **Depends on:** several leagues at once (19.35, which comes with its own pull request), 19.6

### Story 19.37: League mergers

The second later idea from the owner's message quoted in 19.36: two leagues become one. Nobody builds it yet.

- **The owner decides first:** what a merger is. For example, whether all teams come along, what the new league is called, and whether it can only happen between seasons.
- **To work out:** league sizes, since a season takes only certain numbers of teams, new divisions, two teams with the same name, and keeping both leagues' champions and stats.
- **Depends on:** several leagues at once (19.35, which comes with its own pull request), 19.7, 19.29

### Story 19.38: Career stats by league and season, and player cards

The owner on 2026-12-22, about the career stats page: "it should be broken down a little more by season, league etc etc, no?", "Same for player stats pages", and "Maybe player stats pages can look more like the back of a baseball card maybe?"

- **Done when:** A team's page has its record in every season of every league, with playoffs and exhibitions apart, and one pick changes every number on the page. A player's page is the back of a baseball card with a line for each season, also when opened from a league. The lines add up, forfeits and old games included. What was never saved is said, not guessed. Nothing changes in what is saved.
- **The card's career line** counts regular seasons only, as on real cards. Playoffs and exhibitions have lines of their own.
- **Later:** a portrait on the card, once players have a permanent look (12.23), and "led the league in" on it.
- **Pull request:** [#504](https://github.com/maniator/blipit-legends/pull/504)

## Epic 20: Extra 3D features

Approved ideas that were set aside for hit locations and fielding (17.3). Those are in, so highlights are being built again, and photo mode after them, because they change the same files. Next big moment runs the game ahead, so it waits for the new engine instead of being built twice. Photo mode and Next big moment each have a branch with the work so far, about 680 commits behind `master`, so their first step is merging `master`.

### Story 20.1: Highlights after a 3D game

Play the best plays in a row from the final card.

- **Done when:** Five to eight plays run in a row, each with the inning and score of that moment, on an upright phone and a wide screen. Nothing hints at the result before the end. A game resumed from a save says that only the plays since then are included. `broadcast-highlights.spec.ts` passes. The code reads typed play events only, so that the new engine can feed it.
- **Pull request:** [#400](https://github.com/maniator/blipit-legends/pull/400)

### Story 20.2: Photo mode

Pause, move the camera and save a clean picture. Opened from the More menu, but not while a manager decision waits.

- **Depends on:** 20.1
- **Done when:** The saved picture has no controls, and one taken in a replay shows the score of that moment or none. Saving and sharing are tried on a real phone.

### Story 20.3: Next big moment button

Runs ahead quietly and stops before a tense at-bat. First row of the More menu.

- **Depends on:** 18.6. Six of its browser tests failed in the cloud for an unknown reason, so explain those first
- **Done when:** It judges only the situation, never the coming result. It always stops for manager decisions and before the last out can fall. A complete game played by skipping matches Classic line for line.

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
- **Pull requests:** [#360](https://github.com/maniator/blipit-legends/pull/360), [#300](https://github.com/maniator/blipit-legends/pull/300)

### Story 21.4: Help for the More menu, seats and radio

These are live, and help doesn't mention them: the More button, "Watch from", "Change seat", "Big screen", and radio without the picture.

- **Done when:** Help explains all three ways to watch, searching for "seat" and "radio" finds them, and every button on the 3D bar is in the table.

### Story 21.5: Ballpark sound in Classic

The first request asked for organ and crowd sound in both Classic and 3D. Only 3D has it, though ORG-2 was marked done for both.

Comes after 14.13 and 21.6, in the same thread. The sound follows what is shown on screen, so that the new engine can feed it later (18.16).

- **Done when:** In Classic you can turn on organ and crowd sound, with their own volume and mute. Nothing downloads until you do, and after that it works offline. Rally music plays only in a real rally. Someone has listened to a full Classic game.

### Story 21.6: The right tune at the right moment in Classic

Found on 2026-12-22 while working on the music. In the regular game, the seventh-inning song had wrong notes and the win fanfare played when your team lost.

- **Done when:** The stretch song matches its public-domain score note for note. The fanfare plays only when your team wins, and a loss has its own ending or silence. Each has a test.
- **Pull request:** [#414](https://github.com/maniator/blipit-legends/pull/414)

### Story 21.7: New logo and icons

The owner on 2026-12-22: "Can you also have a swarm redesign iconography and the logo? I really don't like it". Covers the logo, the app icon and the icons inside the game.

The owner picked "The Legend" the same day.

- **Done when:** The new logo is a true vector, still reads at the smallest app icon size, is original, and replaces the old one everywhere, including the installed app and the help site. Icons keep their labels for screen readers, and `docs/style-guide.md` describes the new set.
- **Pull request:** [#425](https://github.com/maniator/blipit-legends/pull/425)

### Story 21.11: The announcers call the regular game

The owner asked on 2026-12-22 for the recorded radio announcers in Classic, which uses the browser's own voice.

- **Depends on:** the recordings of 14.12, by the same thread
- **Done when:** With the announcer's sound on, the recordings of Walt and Jim call the game and the next pitch waits for them as it does for the voice today. One voice calls a whole game: the browser's own only where there are no recordings, so two never mix. On Fast he makes only the short calls of plays and gives the final score, and Instant stays silent. Lines without a recording stay on screen, and so do manager decisions. Nothing downloads with the sound off, and only what is heard is kept on the device: the whole set is saved by 3D Broadcast or when you ask for it.
- **In two steps:** Walt alone first (2026-12-22, PR 496). Then Jim, with the welcome, the sign-off, a word on the bigger plays and some talk between pitches.
- **Pull requests:** [#496](https://github.com/maniator/blipit-legends/pull/496), [#517](https://github.com/maniator/blipit-legends/pull/517)

### Story 21.12: The main theme plays on in help

The theme stopped when you opened help from the home screen.

- **Done when:** It carries on from the same spot on every help page and back in the app, with one mute for both. Someone who comes straight to help, or opens it in a game, hears nothing.
- **Pull request:** [#418](https://github.com/maniator/blipit-legends/pull/418)

### Story 21.13: A link to our studio

The last line of the home screen says "A Gumlark game" and leads to the studio's page in a new tab, where the other games are. It takes the place of a link to Verticopolis ([#424](https://github.com/maniator/blipit-legends/pull/424), closed).

- **Done when:** The link is on the home screen and clear of the sound controls at every phone size. It goes in only once gumlark.com opens without a security warning.
- **Pull request:** [#463](https://github.com/maniator/blipit-legends/pull/463)

### Story 21.14: The studio's intro on the first visit

The owner wants the studio's short "Big Chew" clip when the game opens, without slowing the game down.

- **Done when:** It plays once on each device, only when the app opens at the home screen, while the app loads underneath. A tap or a key skips it. It doesn't play with reduced motion, and if anything in it fails, the game just carries on. It goes in together with 21.13.
- **Pull request:** [#461](https://github.com/maniator/blipit-legends/pull/461)

### Story 21.8: Report forms on GitHub

The owner on 2026-12-22: "we should make issue templates for GitHub than can be linked to instead of the current 'create GitHub issue' link", and Contact should open GitHub in a new tab instead of the contact page.

- **Done when:** GitHub has a form for something broken, one for a play or call that looks wrong, and one for an idea. The home screen and the crash screen lead straight to them in a new tab. The report page keeps the email address, at the end, for players without a GitHub account.
- **Pull request:** [#413](https://github.com/maniator/blipit-legends/pull/413)

### Story 21.9: Better colors for new teams

The owner on 2026-12-22 asked how a new season's teams get their colors, and agreed to better ones. Until now there were ten pairs, given out at random.

- **Done when:** Teams made for a new season get their colors saved with them, out of about 60 pairs, and no two teams of an 8-team season look alike, teams the player picked included. A name that suggests a color gets it when it's free. Teams made earlier keep the colors they have.

### Story 21.10: A logo for every team

The owner on 2026-12-22: "should it generate some sort of team logo". Out of five styles they chose mascots, with a decorated letter on caps.

- **Done when:** Every team, old or new, has a logo drawn in the app from its name and colors, always the same and also offline. It shows on league pages, standings, schedules, team pages, scoreboards and lineups, and on 3D caps and jerseys. In the team editor you can pick another mascot, or take the logo off the 3D uniforms. Uploading a picture is not part of it.
- **Pull request:** [#464](https://github.com/maniator/blipit-legends/pull/464)

### Story 21.15: Choose the team's jerseys

The owner on 2026-12-22: the logo belongs on the front of the jersey, and "maybe have options for the user? With defaults". From a page with every option they chose the hat logo as the front that teams start with.

- **Done when:** In the team editor you can pick the front of the jersey (hat logo, short name, small or big mascot) and its stripes (automatic, five kinds), see both at home and on the road, and go back to the automatic jersey. The choice shows on 3D players and in the app's drawings of uniforms, is saved with the team, and can change during a season. Teams made earlier keep their stripes and get the hat logo, unless they took their logo off.
- **Later, if the owner wants it:** team name at home and city on the road, gray road jerseys, and player names on or off. After that sleeve, cap logo, brim, cream or club color at home, and a small number on the front.
- **Pull request:** [#510](https://github.com/maniator/blipit-legends/pull/510)

### Story 21.16: A guide for new teams, and one page for each team

The owner on 2026-12-22 found the team editor in need of "a wizard or tabbed somehow", with players always shown in 3D, and picked the design with a guide and a team page.

- **Done when:** A new team takes three steps, and "Fill the rest" can finish it. A saved team has one page for its look, lineup, bench and pitchers, and its name can be changed. Viewing or editing a player always shows them in 3D with their own face and number, and something sensible shows while that loads or where 3D can't run. Every error leads to the place to fix. A designer, an accessibility reviewer and new players who haven't seen the design have tried the built version, and what they found is fixed.
- **Depends on:** 12.23

### Story 21.17: No long dashes in what players read

Agreed with the owner on 2026-12-22.

- **Done when:** The play-by-play and the other sentences that players read have no long dashes. A dash that stands for "nothing" in a stats table can stay.

## Epic 22: Project tools and older open work

Reviews, checks and pull requests from before the 3D work.

### Story 22.1: Game review skill

- **Pull request:** [#335](https://github.com/maniator/blipit-legends/pull/335)

### Story 22.2: Ten reviewers for game reviews

- **Done when:** Merged.
- **Pull request:** [#346](https://github.com/maniator/blipit-legends/pull/346)

### Story 22.3: Own checks for the 3D browser tests

3D tests run apart from the required checks, checks for replaced commits stop, and the last browser shard is a required check again.

- **Done when:** 3D has one check that reports on every pull request, even one that skips the 3D tests, so that it can become required (15.9).
- **Pull requests:** [#339](https://github.com/maniator/blipit-legends/pull/339), [#363](https://github.com/maniator/blipit-legends/pull/363), [#393](https://github.com/maniator/blipit-legends/pull/393) (documents-only pull requests skip the tests)

### Story 22.4: Game session refactor

Bring over what is worth keeping from [#270](https://github.com/maniator/blipit-legends/pull/270), built again on today's code. The full list, with who builds what and what is left behind, is "Brought over from pull request 270" in the [new engine PRD](new-engine/prd.md).

- **Done when:** Each league game has its own address that leads back to its schedule. A reload resumes the game, a bookmark never starts one, and a game that can't be opened says why. Seasons can be named and renamed. A season with a missing team is refused. A manager notification opens the right page. Screen readers read the update banner properly.
- **Pull request:** [#389](https://github.com/maniator/blipit-legends/pull/389). #270 was closed on 2026-12-22 with the owner's yes, and its branch is kept

### Story 22.5: Dexie storage migration foundation

First step of a move from RxDB to Dexie. Closed without merging on 2026-12-22, because nothing in the current plans needs it and its code would have to be rewritten. The idea is story 23.11.

- **Done when:** Merged or closed.
- **Pull request:** [#248](https://github.com/maniator/blipit-legends/pull/248)

### Story 22.6: PostCSS update

[#271](https://github.com/maniator/blipit-legends/pull/271) was closed on 2026-12-22: the old copy it names is pinned by styled-components and stays, and it doesn't reach players, because only the React Native build of styled-components loads it. What is left are small updates to build tools, done fresh on `master`.

- **Done when:** In `yarn.lock`, PostCSS 8.5.8 is at least 8.5.15, Vite 7.3.2 at least 7.3.3 and picomatch 4.0.3 at least 4.0.4, and the required checks pass.

### Story 22.7: README and architecture docs match the code

The owner asked on 2026-12-22 whether they are kept up to date. They didn't mention 3D or the packages, and the page on how saves are stored had old names and left out leagues.

- **Done when:** Both are merged, with the README also covering [#374](https://github.com/maniator/blipit-legends/pull/374) and [#396](https://github.com/maniator/blipit-legends/pull/396), and the two paragraphs on spotting duplicate players and teams in `docs/rxdb-persistence.md` corrected.
- **Pull requests:** [#399](https://github.com/maniator/blipit-legends/pull/399), merged, and [#398](https://github.com/maniator/blipit-legends/pull/398)

### Story 22.11: 3D players in their own package

The owner on 2026-12-22: "Which monorepo package will store the skeletons and animations etc? That will be a separate module, ya?" The 3D player models, skeletons and animations, and the code that plays them, move out of the app into a package of their own, apart from the engine and from the screens of 23.7.

It is one package, `packages/scene3d` (`@blipit/scene3d`): players, movements, ballpark, cameras and the big screen, with their models and the scripts that build them. What reads the state of a game stays in the app: turning plays into scripts, and `BroadcastScene` with the seven files around it. The owner on the same day: "Add to backlog and stack that work please". So it is built now, on top of the open 3D work.

- **Merges when:** It breaks none of the open 3D pull requests: each of them is merged first, or comes across with `scripts/broadcast/move/bring.mjs`.
- **Done when:** The app shows the same 3D as before, checked with the photo booth of 13.9. The package doesn't import from the app, and it changes no game result. The source and license of every model and animation move along, and the credits page still shows them. The package has its own README and docs. 3D is still downloaded only when it is first opened, and works offline after that. The scripts that build the models work from the new place.
- **Pull request:** [#484](https://github.com/maniator/blipit-legends/pull/484)

### Story 22.8: Shared lists stop causing conflicts

Almost every 3D pull request adds a line to `docs/broadcast/regressions.md`, `docs/broadcast/assets.md` and `credits.ts`, so they keep running into each other.

- **Done when:** Each entry has its own file, the tables in `docs/e2e-testing.md` sit next to the tests they describe, and the credits page shows the same as before.

### Story 22.9: PostHog instead of Google Analytics

The owner on 2026-12-22: "Can we add proper posthog analytics to blipit so everything in the studio is using the same analytics suite as best as possible?", and "Yes replace it" about Google Analytics. How it works: `docs/analytics.md`.

- **Done when:** The game and the help pages report page views and every event they had to BlipIt's own PostHog project, from `blipit.net` only, without cookies, saved ids, recordings, IP addresses or names. Google Analytics is gone and its cookies are removed. The Privacy section says so. Events are seen arriving from the live site.
- **Pull request:** [#475](https://github.com/maniator/blipit-legends/pull/475)

### Story 22.10: Ask before cookies and recordings

The owner wanted cookies and recordings, only for players who say yes to a small question, and approved pictures of both on 2026-12-22.

- **Done when:** Players are asked once and can change their answer later. Without a yes, everything stays as in 22.9. Recordings hide what people type and name. The rules for children have been checked, and the owner has approved the question and what a recording shows.
- **Depends on:** 22.9
- **Pull request:** [#481](https://github.com/maniator/blipit-legends/pull/481)

### Story 22.12: See the errors players run into

The owner on 2026-12-22 wants error reporting in PostHog for all of the studio's projects.

- **Done when:** Errors that nothing catches reach PostHog by themselves, with a readable place in the code, and without names or save contents.
- **Depends on:** 22.9
- **Pull request:** [#481](https://github.com/maniator/blipit-legends/pull/481)

### Story 22.13: Search engines find BlipIt and its help

The owner on 2026-12-22: "Is proper seo set up for blipit and all related pages?", and "Ok fix it all please" about the Gumlark project's advice. How it works: `docs/seo.md`.

- **Done when:** The home page says what the game is without scripts, and links to the help. The home screen keeps its one short line, as the owner asked. `/sitemap.xml` is a real site map, `robots.txt` names it and the help's, and both are submitted in Google Search Console. Every help page has its own title, description and share picture. Structured data names Gumlark as the publisher. The owner has seen the new words before they go live.

### Story 22.14: See which visits come from search

The owner on 2026-12-22: "And how analytics for seo stuff should be set up". It needs no new events and no change to the game or the help, which already report the site a visitor came from.

- **Done when:** The BlipIt dashboard in PostHog shows visits from search engines and AI assistants, the first page of those visits, and how many of the search visits start a game. It counts visits, not people, and shows the help apart from the game.
- **Not now:** Linking Google Search Console to PostHog. The studio looks again at about 100 search clicks a month.

### Story 22.15: Run only the checks a change needs

The owner on 2026-12-22, about the code moving into packages: "And then we can have ci run based on what package module changed, yea?"

- **Done when:** A pull request checks the packages it changes, the packages that use them, and the app's unit tests that import what changed. App changes skip the package tests. Shared files, and every push to `master`, still run everything. The required checks always report. Which change runs what is in `docs/e2e-testing.md`.
- **Depends on:** 22.11
- **Pull request:** [#495](https://github.com/gumlark/blipit-legends/pull/495)

### Story 22.20: Every build says which release it is

The owner on 2026-12-22: "we need to stamp and do version releases like verticopolis".

- **Done when:** `/version.json`, every analytics event of the game and the help pages, and every exported save carry the number in `package.json`; the first two also the commit. Seen on an event from the live site.

### Story 22.16: A staging site

The owner on 2026-12-22: "every merge to main won't goto prod", and a staging address like the one Verticopolis has.

- **Done when:** `staging.blipit.net` shows the newest `master`, keeps its own saves, stays out of search engines and opens on a phone. Its analytics arrive and stay apart from the players' numbers.
- **Depends on:** 22.20

### Story 22.17: Releases with a number

Only a release goes to `blipit.net`. Merges keep going live as before until this works from start to end.

- **Done when:** Merging a release pull request raises the number, writes the changelog from the notes in `.changes/`, tags the commit, publishes a GitHub release and puts it live. An older release can be put back in one short, written step, and that has been tried. The owner has approved how players see the number and the notes.
- **Depends on:** 22.20, 22.16
- **Pull request:** [#520](https://github.com/maniator/blipit-legends/pull/520)

### Story 22.18: Know where visits come from and how long they last

The numbers can't tell an arrival from a page opened inside the site, or a game that was watched from one that ran by itself. The owner asked on 2026-12-22 to find and fill such gaps, and to count visits between the studio's sites.

- **Done when:** Every event says whether the app is installed. Page views say where they came from. The time a game runs in front of the player is reported, in Classic too. The link to the studio's site is counted. Errors on the help pages arrive. The event list and the Privacy section say all of it, and each event has been seen once on the live site.
- **Depends on:** 22.9, 22.12

### Story 22.23: The studio's privacy text and window

One privacy text for all of the studio's games, with a small window in each game.

- **Done when:** The home screen and the help open a short privacy window with a "Don't count me" switch and a link to the studio's policy. Language and country are reported only from then on. The owner has seen pictures of it on phone and desktop before it goes live.
- **Depends on:** 22.18 and 22.17

### Story 22.19: Know what managers, leagues and teams do, and leave tests out

The rest of the gaps found for 22.18, and the owner's wish of 2026-12-22 that visits by tests and AI don't count, on the live site, staging or a preview.

- **Done when:** The answers to the manager's questions, seasons that start, end or are given up, saved teams, saves that fail and games that get stuck are reported, and every game says which engine played it. Tests, previews, robots and pages opened with `?count=off` send nothing, and `?count=test` sends with a mark. The event list and the Privacy section say all of it, and each event has been seen once on the live site.
- **Depends on:** 22.18

### Story 22.21: Faster checks

The owner on 2026-12-22, about the checks on GitHub: "because this is ridiculous, it's so slow."

- **Done when:** The checks of a full run take clearly less machine time, and the slowest one is no longer about twice as long as the others. No test is dropped, no check stops being required, and the coverage limits stay.
- **Decided by the owner on 2026-12-22:** The Pixel 5 and the iPhone 15 Pro Max run only on `master`, after a merge.
- **Depends on:** 22.15
- **Pull request:** [#514](https://github.com/gumlark/blipit-legends/pull/514)

### Story 22.22: Say what is new, and keep an update in reach

The owner on 2026-12-22: "how do we signal to a user that closed this modal that an update is waiting?" The studio's games share one answer.

- **Done when:** The notice of a new version shows its number and up to three lines of what is new, with Later and Update now. After Later, an Update button stays on every page and in games. The help lists every release. Updating in the middle of a game goes on from the same pitch, and if the game can't be saved nothing reloads. The owner has seen a phone and a desktop picture.
- **Depends on:** 22.17
- **Pull request:** [#520](https://github.com/maniator/blipit-legends/pull/520)

## Epic 23: Later, once the current work is in

Wishes and plans kept for later. Each needs its own requirements before work starts.

### Story 23.1: Play it yourself

Pitch, swing, field and run yourself.

- **Depends on:** 18.7
- **Done when:** Requirements written. The new engine already has a seat for a person.

### Story 23.2: More manager calls

More control, like baseball sims of the late 90s and early 2000s.

- **Depends on:** 18.7
- **Done when:** Requirements written.

### Story 23.3: Real ads on stadium signs

Paid ads in the park. Settle first whether MLB team and city names may be used in a game that earns money.

- **Done when:** The names question is answered, then requirements are written.

### Story 23.4: Height and weight in player stats

Stored and editable, and matched by the 3D body.

- **Depends on:** 18.18, because height sets the strike zone, and 19.13, because it changes saved players
- **Done when:** A changed height shows in 3D and sets the strike zone.

### Story 23.15: A screen to create a player

A later idea of the owner's from 2026-12-22, "after we set up the monorepo properly": "a character creation screen to set height, weight, and all the facial and body features". Nobody builds it yet.

- **Done when:** You can set a player's height, weight, face and body features and see the player in 3D while you do. The look is saved with the player and is the same in every game. The rest gets worked out with the owner first.
- **Depends on:** saved looks for every player (12.23, which comes with its own pull request), 22.11, 23.4, 23.7

### Story 23.5: Varied stadiums and jerseys

Parks and jersey designs you can pick. Trim that differs by club comes with 12.3.

- **Done when:** Requirements written.

### Story 23.6: 3D as the default view

New games open in 3D.

- **Depends on:** 15.7 and 18.18
- **Done when:** The owner gives a final yes.

### Story 23.7: Screens in their own package

Move the screens to their own package in the monorepo. The 3D parts get one of their own (22.11). The engine already has one, and the rules for teams, stats and seasons have theirs since 19.11.

On 2026-12-22 the owner agreed to wait until the new engine is in. The move renames nearly every file, so new 3D work would have to pause for it, and the old code would be moved only to be deleted.

- **Depends on:** 18.7
- **Done when:** The app builds from the new package with no visible change.

### Story 23.8: Light and dark mode

Stages A to E in [light-dark-mode/plan.md](light-dark-mode/plan.md).

- **Done when:** See the plan. It is older than 3D and the help site, so check its file lists first. Text keeps 4.5:1 contrast in both modes, and the choice survives a reload.

### Story 23.9: Settings page

The `/settings` page from [docs/settings-ia.md](../../docs/settings-ia.md).

- **Depends on:** 18.18
- **Done when:** The spec is updated for the 3D settings. Then every setting that isn't about the current game is on `/settings`, with the same saved values.

### Story 23.12: Real people record the announcers

Shelved by the owner on 2026-12-22: the computer-made voices of 14.12 are the plan. This comes back only if those don't satisfy the owner.

A script for recording both announcers, Walt Brannigan and Jim Calder, is ready and kept in the project, not in this repository. It is three PDFs with about 3,250 numbered lines. The lines heard most come first, after a test of ten lines.

- **Starts when:** The owner has listened to both computer-made voices and wants people instead.
- **Before recording:** Write the script again if the announcers' words changed, but never renumber it once recording has begun. The ten test lines come first, with the reader's written permission to use the recordings in the game.
- **In parts:** Jim's first 74 lines, about 20 minutes, then 420 of Walt's, about an hour and a half. All of it is an estimated 3 hours for Jim and 6.5 for Walt. Before Walt can switch over, he needs a few more lines without names: with only those 420 he stays silent on 3 to 7 plays a game.
- **Done when:** An announcer switches to the recordings only when they can carry a whole game, and a person's voice and a computer's are never mixed for one announcer. The credits say who speaks, and the note that the voices are AI goes away for that announcer.
- **Depends on:** 14.12

### Story 23.13: An online paid service

An idea of the owner's from 2026-12-22, for the backlog only. Nobody plans or builds it, and what it would include is open.

- **The owner decides first:** what is paid and what stays free, whether players get accounts, and what it may cost to run. Also what it offers beyond a server that people run themselves (23.14).
- **Depends on:** 19.12, because online saves need all saving in one place, and 23.14
- **Done when:** Written once the owner has decided.

### Story 23.14: A server anyone can run

The owner on 2026-12-22: "we can add a server package that anyone can run to host online services if we ever don't host ourselves (and give people an option to add a server) like Minecraft does". For the backlog only. Nobody plans or builds it yet.

- **How it could work:** A server package in the monorepo, and a setting in the game to add a server by its address. A server of our own would run the same package. The engine and league packages already run without screens or a database, so a server could use them as they are.
- **Done when:** Its requirements come first. Proposed for them: the server decides every result, not the player's device, so nobody can cheat. The game keeps working offline without any server.
- **Depends on:** 18.18, 19.12

### Story 23.11: Replace RxDB with plain Dexie

RxDB, the database library, is pinned to a beta and limits how many tables can be open: 16 there, 13 in the current release. Blipit now has 13. It also can't save to two tables in one step. Dexie, which RxDB uses underneath, has neither limit.

- **Starts when:** The old engine is gone (18.7), and the storage module, the only code that touches the database, is in together with backup and restore (19.12 and 19.13). Even then, only if a 14th open table is needed, a browser or security problem has no fix in an RxDB version that fits, or RxDB is shown to cause slowness or lost data.
- **Start fresh:** [#248](https://github.com/maniator/blipit-legends/pull/248) is reference only. Its branch, `storage/dexie-migration-foundation-v2`, keeps the plan.
- **Keep from it:** Old save files must still import, so their signature key `ballgame:rxdb:v1` never changes. Copy the data once, never reset it, and never write to both databases.
- **Fix in its plan:** The copy leaves out seasons and the new engine's games. If it is cut short, the next try refuses to run. Switching back to RxDB can leave games behind on the other side. Its newer Dexie can't load beside the one RxDB brings.
- **Done when:** A real old database, seasons included, opens with every record intact, an interrupted copy finishes on the next try, and RxDB is gone.

## Epic 24: What new users ran into

Problems found on 2026-12-22 by testers who played the live site as new users, and by the owner in a live game.

### Story 24.1: Create a team without getting stuck

Making a team was the lowest-graded part of the new-user test: "Generate Random" wiped the typed name, one empty spot meant starting over, errors came one at a time, new players broke the stat limits, and a reload lost everything.

- **Done when:** A typed name, city and short name stay when players are generated. Open spots can be filled, and the last roster brought back. Every problem is listed at once, next to Save. Unsaved work survives a reload. Stats stay closed until asked for.
- **Pull request:** [#491](https://github.com/maniator/blipit-legends/pull/491)

### Story 24.2: Say what each strategy does

The owner on 2026-12-22: "We should also define what all these mean in the live game, no?" and that the native list should not be used. Design and accessibility reviews agreed.

- **Done when:** A list that is a bottom sheet on phones and opens in place elsewhere, in Classic and 3D, says what each strategy gains and costs, in words measured in whole games. The pinch hitter's question says it too. Looking through the list never changes the game.
- **Pull request:** [#491](https://github.com/maniator/blipit-legends/pull/491)

### Story 24.3: Show the field on small phones

In Manager Mode on a 360 by 640 phone the controls took all the room and the field was gone.

- **Done when:** On phones the field comes right after the score, and the field and the pause button are both in view at 360 by 640. No control is lost.
- **Pull request:** [#491](https://github.com/maniator/blipit-legends/pull/491)

### Story 24.4: Keep technical extras out of the way

Boxes for pasted JSON on Teams and Saves, a seed box between a new user and Play Ball, and a career stats page full of zeros.

- **Done when:** Pasting is folded away, the seed comes after Play Ball, and career stats opens on a team that has played or says how to get stats.
- **Pull request:** [#491](https://github.com/maniator/blipit-legends/pull/491)

### Story 24.5: Tidy the panels left over from Classic

The owner on 2026-12-22: "should we remove some things that were needed in classic like the logs shown to the user?" They then chose to tidy both views. The Hit Log and the play-by-play told the same game twice, neither well: the play-by-play named no batters.

- **Done when:** The play-by-play has a line for each play, by name, also after a reload, and a button for every pitch and manager's decision. The Hit Log is gone, the umpires are folded, and player details show only for a picked batter. In 3D all of it is one closed line under the picture, and screen readers hear each play's result in both views, never before it is shown.
- **Pull request:** [#491](https://github.com/maniator/blipit-legends/pull/491)

### Story 24.6: Rename a saved team and its players

Every field of a saved team was locked, so a typo in a name stayed for good. The owner on 2026-12-22 chose "Names yes, ratings stay locked".

- **Done when:** A saved team's name, city and short name and its players' names can be changed, and the new names show in the career pages. Ratings stay locked. A team in a running season keeps its names until the season is over, and the page says so.

### Story 24.7: One standard for windows and buttons

The browser's own question boxes, and buttons that swap sides from screen to screen, made testers unsure what a tap would do.

- **Done when:** `docs/windows-and-buttons.md` holds the rules shared with the studio's other games, and deleting a team or save and leaving the team editor with unsaved changes ask in the game's own window, which follows them.
- **Left:** The leagues pages and the question before the oldest save is replaced still use the browser's box.
