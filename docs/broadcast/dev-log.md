# 3D Broadcast — Development Log

Newest first. Records what was done, by which agents and skills, and what was actually tested.

## 2026-12-24 — Both teams loosen up before the game

- The pregame has two acts now. In the first, `timeline/loosenUp.ts` has both teams play catch, stretch and run on their own side of the outfield during the welcome. In the second, the home side takes the field from there and the introductions go on as before.
- On the air it takes no longer: 92 s, 52 s when nobody can be heard reading the orders, and 37 s at Brisk. From a stadium seat it is 37 s instead of 24 s, because a fan sees everybody walk over. Fast has no time for it.
- `PlayScript.acts` holds scripts that are shown one after another, each with a clock of its own. The Director keeps one clock, one set of cues and one Skip for the whole.
- On the air the cut to the pitcher hides that the battery is on the mound already. In the stands both come out of the dugout.
- Nobody is on the infield in the first act, so a grounds crew has room to work there.
- Tested with the scripts: nobody jumps between the acts, runs into somebody or outruns a person, and every camera has something to show. Watched on the pull request's preview, in Chrome on a Windows PC, on the air at Realistic. Not from a seat, nor on a phone.
- To come: the starters in the bullpens.

## 2026-12-24 — Logos on the grass

- Asked for by the owner: the Blipit logo and the home team's logo on the field, one on each side of home plate, as in a real stadium.
- Real parks paint a pair in the strips of foul grass, along the base lines, from just past the dirt around the plate to about a third of the way to the base ([Citi Field before a 2022 Wild Card game](https://commons.wikimedia.org/wiki/File:Citi_Field_before_the_start_of_Game_3_of_the_2022_National_League_Wild_Card_Series.jpg)), sprayed on the blades with a white edge and green showing through ([Progressive Field, 2016](https://www.flickr.com/photos/apardavila/30540506705)). Ours follow both. No real logo was copied.
- The home team's is on the first-base side, in front of its dugout, and Blipit's on the third-base side. They are 7.2 m wide, stand upright toward the infield, and keep off the plate's dirt, the on-deck circles, the coaches' boxes, the runner's lane and the warning track (`field/logos.test.ts`).
- The ground's shader paints them, so they take the park's light at every time of day, and the mowing shows through. One texture for both, 512 to 2048 pixels wide by picture quality, drawn at run time (`fieldLogos.ts`); nothing is downloaded. A team that isn't saved any more gets its letters on a disc.
- The pitching camera's picture is too narrow to show them, as on television. They show from behind the plate, from the seats, on plays and in the wide views.
- Checked by drawing the ground's real shader alone in software, and then in a game on the pull request's preview, in Chrome on a Windows PC: right by day, at sunset and at night, with the stands and players. Not tried on real phones.

## 2026-12-24 — Tag-ups worth getting up for

- Reported by the owner: a tag-up after a fly out didn't sound as exciting as it should, "base hit to center field" sounded like a robot, and "and the side is retired" sounded cut off.
- **Crowd.** It cheered for the side that got the out, so a home run scored on a fly ball was groaned at, and the organ played for the visitors'. Now it cheers for the side that gained the run or the base, and gets on its feet as the runner leaves.
- **Picture.** With the new engine it never cut to the runner who tags up: that hung on a motion which only the old engine's plays have. It goes to the lead runner 0.3 seconds after the catch now.
- **Booth.** Walt calls the race in two steps, the runner leaving at the catch and what came of it. Today that is "Caught, and here comes the runner!" and the calls that steals already had; the new lines written for it join in by themselves once they are recorded.
- A runner thrown out at the next base was said to have been doubled off, as the engine names no base for a tag short of it. The throw tells now.
- The two bad takes are out of the game until they are recorded again. The other calls for those plays stand in.
- `regressions/tagUps.test.ts` holds all of it on whole games. Not yet seen or heard in a running game.

## 2026-12-24 — Ballpark signs that read whole

- Reported by the owner: an ad looked off center, some of the "Your ad could be here" signs were covered in the TV report, and the ribbon should cheer for the team by name.
- The off-center one was the board that turns behind the plate. Its words sat in the right four fifths, since an upright phone cut off the left fifth. The board is now only as wide as such a phone shows (3.7 m instead of 4.6 m, with the same right end), its words are in its middle, and its left neighbor moved up so that the gaps stay even.
- "Your ad could be here" hung in the left-field corner, which the score bug covers and few hits show. It is on the wall in right-center now, and a sponsor took the corner. By projection on the outfield cameras, a sign there takes about 7.5% of a desktop picture instead of 4%, and 3% of an upright phone's instead of 1.4%.
- The ribbon boards say "Let's go" with the team's name in place of its letters.
- Marigold Dairy is Teasel Dairy, also asked for by the owner. No recorded line says the old name.
- Checked by projection and unit tests, not yet by eye in a running game.

## 2026-12-24 — Fans of every build

- Asked by the owner: "Vary the fans' builds". The seventeen photographed bodies, and the seventeen near a seat, are nearly all slim, so the stands looked like one family.
- `ballpark/crowd/builds.ts` gives every point of a body a move towards somebody heavier. Each person takes a share of it in the shader: about a quarter are slimmer than the model, a third close to it and the rest heavier, some with a belly. Children only differ a little and never have one. It follows from the park's identity like everything else about the crowd, and the rest of each person's look is as it was.
- Backs, hands, eyes and caps don't move, so chairs, claps, cups and sunglasses fit as before. Hands beside a wider waist go a little farther out.
- Nothing is downloaded. Reading the crowd takes about 70 ms longer on a desktop, and it holds 0.5 MB more. On an RTX 3060 in Chrome at 1280 × 720 the graphics card needs 6.13 ms instead of 5.91 ms a frame for the pitching camera at high quality, and the same as before, 1.3 ms, at low. Not measured on a phone.
- Seen in Chrome before and after, by day and at night: pitching camera, close by and from a seat. `seated`, `clearance` and `joined` now measure the slimmest and the heaviest of all 34 people, and `builds.test.ts` fails if everybody is built alike, children get bellies or anybody grows into their chair.
- A shirt under a jacket gets the move of the cloth above it. Before that it came out at the hem of some heavy people, because a jacket has fewer points and goes straight where the shirt bends.
- The simpler bodies drawn farther off may have no point between hips and chest, so bellies were gone there and popped out as somebody came near. Their clothes are now moved to where they are on the detailed body.

## 2026-12-23 — Joke commercials on the big screen

The six commercials that the announcers read between innings now have a picture on the big screen: `packages/scene3d/src/bigscreen/commercials`. Each is one function of the time and of three beats (when the question, the answer and the joke come), so pausing and seeking just work and the picture lands on the words whatever the recording's length. The feed's `commercialLine` carries those beats from the voice; without it the screen starts two seconds into the break and keeps its own time.

- One is up only in the break, for about ten seconds, at realistic and brisk pacing, and never in a break with a race or a cap game.
- Nothing flashes: over all of them the whole picture's brightness never changes by more than a tenth between two frames.
- Viewers who want less movement get one still picture, from before the joke.
- Everything is drawn in code, nothing is downloaded.

## 2026-12-22 — The studio's own signs

- Asked for by the owner: Verticopolis behind the plate and twice on the outfield wall, Gumlark on the wall and beside the first-base dugout, and "Your ad could be here" with hello@gumlark.com in the left-field corner.
- They hang in the same places in every park (`fences.ts`); the made-up sponsors share the other boards. The signs are drawn in code (`houseSigns.ts`) into free places of the sponsors' texture, which has ten rows now, so there is nothing to download.
- The board behind the plate turns to another sign each half inning, also asked for by the owner: Verticopolis two times in five, and Gumlark, the ad offer and two quiet sponsors in between, in an order that comes from the park. It goes by the half inning of the play on screen (`Ballpark.turnSign`), so a replay or a highlight has the sign the play had, and it turns with the cut to a new half inning. Only someone who keeps a camera or a seat facing the plate sees it change, between innings, as at a real park.
- Signs on that board have letters duller than the ball. An independent code and game review found that the first version's pale letters hid the ball in the slow replay from low center field, which the board nearly fills, and that upright phones cut off the first letter.
- `houseSigns.test.ts` checks places, shapes, drawing and turns, and that the board is in the pitching camera's picture; `regressions/turningSign.test.ts` that no half inning starts with a picture of it. Real phones were not checked.

## 2026-12-22 — Plays as the new engine recorded them

- Asked by the owner: "Should try to show as accurate as possible in the rendered game." With the new engine, 3D still made up its own version of a ball in play: 276 of 434 went to another third of the field, runners thrown out on a hit kept standing there, and nobody ran on a wild pitch.
- `timeline/trackPlay.ts` and `trackRunners.ts` now follow the engine's track and steps: where the ball goes, who gets to it, who drops it, every throw, tag and turn, and everybody who runs. `gotAway.ts` does it for a ball nobody hit: wild pitches, passed balls, dropped third strikes, and steals on which more happened than one throw and one tag. A plain steal keeps its own picture, with the fielder who really took the throw.
- The engine adapter puts `steps` beside `track` on each pitch, and the same record on a steal. Neither is saved, and results don't change. The game's view, which is saved, now also has the spots where the fielders wait. Games on the engine from before are drawn as they were.
- A throw to somebody still running to the bag no longer stops them short of it (`scriptDraft.ts`), and an infielder makes room for a home run trot only once they have arrived (`watching.ts`).
- `regressions/sameStory.test.ts` holds the picture of three whole games against the play-by-play and the record: ball, fielders, bags, outs, errors, loose balls and runs. It was run on 21 games while building; with the recorded plays turned off, six of its eight checks fail.
- Left: on a few long runs that end in a pickup, fielders go at 10 to 12 m/s for a moment. A runner still going when a throw beats him slides in up to 4 m from where the engine tagged him. A short game review of five filmed plays found that the camera stayed on the outfielders after a dropped fly while a run scored; it now goes to the hitter. Still open from it: a bobbled grounder looks much like a clean pickup, the lead runner is not shown on it, runner and fielder overlap at a bag after some plays, and outfielders stand still for seconds once the throw is in.

## 2026-12-22 — Jerseys with the logo on the front

- The front of a jersey has the hat logo over the heart instead of the abbreviation, unless the team's user picked something else in the editor: the short name, a small mascot or a big one. Teams that took their logo off keep the short name.
- The stripes can be picked too, or none. Automatic ones are the same as before for every team (`packages/league/src/teams/jerseyStripes.ts`, compared with the old code for 5,000 pairs of colors).
- The logo on the chest is a third drawing on the team's texture, so a team now has one texture for home and one for the road. On white and gray the letter wears the club's color, since the cream of the cap would vanish there. On a shirt of its own color a mascot has a wider light line around it.
- Letters show until the drawings are ready. No file is downloaded for any of this.

## 2026-12-22 — A run that looks like a sprint

- Compared with the raw recording, joint by joint, and by two reviewers who had not seen the notes. The recorded cycle did not close, so shoulders and trunk jolted on every left step; `packages/scene3d/scripts/motion/recorded/running.py` now spreads the difference over the stride.
- Starts are low (44 degrees of lean) with short, quick steps, and a start goes on as the run itself (`runsOn`), so no foot skids where one takes over from the other. Runners pull up more gently.
- The arms swing harder at speed, and a runner at full speed never straightens one: the elbow keeps at least 45 degrees.
- The "second elbow" as the bat drops was the forearm: the bat pointed straight behind the hitter, which wrung the hand right round (up to 180 degrees). The bat now trails and falls beside him, and `regressions/arms` measures the forearm of every hitter in a game.
- Runners who score slow down past the plate, not on it, and go round the first baseman when they set off from the lead. Nobody runs a liner faster because it will be caught.
- Beside openly licensed film of a big leaguer on the bases, stride, heels and arms match; ours leans forward a little less, left as it is because the owner likes the look. Known leftovers: the last steps of a steal speed up too much, and the turn at first is flat.
- The first clip had the elbows swinging back level with the shoulders, and the owner did not like it. The recorded quick runner's arms were already that high, and driving them harder made it worse. `elbowDown` in `motion/arms.ts` now slows an upper arm down behind the ribs. On the film the elbow stays about half an upper arm below the shoulder, as ours does now.

## 2026-12-22 — Sleeves that fit the arm

- Reported by the owner: "shirts look very billowy at the sleeves". The cloth solver left them hanging open like bells, 48 cm around at the end, with a hem that ran up and down.
- `trim_sleeves` in `clothing.py` takes in what hangs farther than about 1.5 cm from the arm, keeps the folds, and cuts the hem straight. The end is now 38 cm around.
- `kept` in `lod.py` holds a ring of points around each sleeve's end at every level. Without it the simpler models lost a corner there and the arm showed through from behind, as it had before. The far model gets a few more triangles, so that the marks on the sleeves stay whole.
- Reviewed with the BMAD code review and a game review; the ring came from them.
- `regressions/waiting.test.ts` caught that the first version also pulled the sides of the shirt out toward the arms, which then hung less straight. Only cloth that moves with the arm is taken in now.
- The cloth texture keeps its scale (`CLOTH_SCALE` in `build.py`), so the pants stay exactly as they were.
- `renderer/characters/gear.test.ts` measures the end of each sleeve at every level. The files grow by about 7 KB. Real phones were not checked.

## 2026-12-22 — Dives and leaps come back in slow motion

- A dive or a leap that gets somebody out is shown again by itself, close on the fielder: dives from a low camera, leaps from high up. Diving stops that start a ground out count too. There are about two every three games; leaps are much rarer. A double play, or an out that matters, is shown after the dive.
- Realistic pace only, unless the play is big enough for Brisk anyway. All the rules for replays hold: none while a manager has to decide.
- `director/replays.test.ts` checks such plays from many games, with the ball in the picture as it reaches the glove. Ten dives and four leaps were looked at frame by frame.

## 2026-12-22 — Pants that look sewn

- The first try smoothed the whole crotch, and the owner was not sure: it looked molded. Now only the spot the cloth solver pinches is eased, and the folds that run into it stay.
- The tab that hung between the legs was cloth that had sagged over to the other leg. `clothing.py` puts it back on its own side by where it was in the rest shape, so the legs part in a point.
- Large flat gray patches with hard edges on the thighs were painted creases that all hit the limit (`paint_kit.py`). They now fade, and soft folds are painted at the crotch, seat and knees.
- `kitMaterial.ts`: shade starts softly on cloth, and white cloth no longer glows yellow-green from the grass. This changes shirts too.
- Shoes came through long pants at the heels. `over_shoes` in `clothing.py` lifts the hem off them.
- Pants get 200 more triangles nearby (150 for the high ones) and more where knees and hips bend. Shirts get 30% more in the far model, or the league's mark lost its shape there. All files together shrink by about 34 KB.
- `renderer/characters/gear.test.ts` measures the knot, the tab and the heels, and fails on the old files. Real phones not tried.

## 2026-12-22 — A real baseball

- The ball was a plain white sphere that glowed. It now has off-white leather, one raised seam in the shape and length of a real one, and 108 red stitches on each side. The shader sews them (`packages/scene3d/src/renderer/scene/baseball.ts`), so they stay sharp in a close-up. Nothing is downloaded. Size and place are as before.
- It turns with the hand that holds it, gripped across the seams, and spins in flight. The bend of the pitch gives the direction (backspin on a fastball, topspin on a curve) and its speed the rate: about 2,300 turns a minute at 95 mph. Grounders roll (`timeline/ballTurn.ts`). At full speed the stitches run together ; a slow replay shows them turning.
- It still glows a little from far away, so that it can be followed on a phone.
- Reviewed with the BMAD code review and a game review. From them came a seam that shows from the television cameras too (the leather was overexposed), four seams a turn on fastballs, and blur only across the way the ball spins. Not there: a printed stamp.
- Tests: `renderer/scene/baseball.test.ts` and `regressions/ballSpin.test.ts`. Real phones not tried.

## 2026-12-22 — Team logos on uniforms

- Players and coaches wear their team's mascot on the left sleeve, 8.8 cm wide, and its letter on the front of caps and batting helmets. Catcher's helmets have none, because the mask is in front. The league's mark keeps its places.
- `teamMarks.ts` in `packages/scene3d` puts both into one texture per team, 256 to 1024 pixels wide by picture quality, in the colors worn on the field. The app hands it the drawings (`teamLogos/drawUniformLogos.ts`), and no file is downloaded for a team. They load with the first player, and caps show the plain letter until they are ready. Teams that aren't saved any more keep the plain letter, and umpires wear only the league's mark.
- A team can take its logo off in the editor. Its caps then have the plain letter and its left sleeves are bare.
- They are placed and measured the same way as the league's mark, so `leagueMark.test.ts` covers both: left-handers and helmets for the other ear never show them reversed.
- The fox's tail on an F now curls behind the letter. In front of its foot it read as an E.

## 2026-12-22 — Dives, catches at the wall, tag-ups and late throws

- Fielders dive, jump at the wall and catch where and when `battedBallOf` says they did, and only then. Outfielders brace against the wall or go up it; nobody runs through it after a catch.
- Runners who go on a catch wait with a foot on the bag. On third they do that under every high fly, so it gives nothing away. The picture looks at them mid-flight, and again as they leave.
- On infield hits the ball itself is late (slow, or off the heel of the glove), and the throw goes at once. It used to be on time, with the throw held back until the runner was safe. An error on the throw now goes over the first baseman's glove.
- Nobody stands with the ball waiting for a teammate or a runner: they take it to the bag themselves or bring it closer. `timeline/catches.test.ts` watches this over whole games.

- Runners on second and third wait on the bag under a home run as well, until it is over the wall. Trotting off at once told everybody that it was gone.

## 2026-12-22 — No more knees in the air

- Reported by the owner about two clips: "The running is unnatural again with knees in the air like jogging in place". The recorded run itself was fine. Two things around it were still drawn by hand: the sprint out of the box, off a lead or off the bag (`clips/sprint.ts`) lifted the thigh to 96 to 100°, and the first steps of a jog from standing (`pushOff.ts`) carried the foot forward high up, like climbing a stair (typically 69°, up to 73°).
- The leg now swings the way the recorded runner's does: the heel comes up behind and the foot passes low. Thighs peak at 63 to 71° in a sprint start and at about 59°, at most 63°, out of a stand.
- `regressions/running.test.ts` measures the knee lift of every such start in a whole game. It fails on the old running.

## 2026-12-22 — Voices from the field stay on the field

- Reported by the owner on the live TV broadcast: "two hands, two hands" at random, over and over, and an "I got it" that sounded far too close.
- The first was the home bench: six lines in one 19-second recording that looped for the whole game. Each line now plays by itself, from the same recording, when the play calls for it (`timeline/benchCalls.ts`): "Good eye!" after a ball, "Two hands!" under a high fly, "Watch the runner!" with one on first.
- No player, bench, fan or vendor line comes back within four minutes (`audio/rest.ts`). Fans and vendors are heard about every 20 seconds instead of every 6, because there are 12 of them. Whistles and scattered clapping rest for 40 seconds.
- On TV and radio, every shout now sounds as if picked up from behind home plate, wherever the camera is. In a test scene, the center fielder's went from 22 to 36 dB below full scale, with the crowd at 30. From a seat, or through a player's eyes, distance works as before.
- What the bench says before a pitch depends only on what everybody can see by then; the review found that it could rule out some results. Tested by swapping the result.
- Umpires' calls are unchanged.

## 2026-12-22 — Nobody in the dugout in replays

- The owner: "In the instant replays the dugout is empty!!" People were only seated for the live cameras known to show them, and a replay looks from somewhere else. Bullpens had the same fault. Both now have their people from the start of a play to its end, whichever camera is on.
- Base coaches were missing during intentional walks, and the designated hitter vanished from the bench while the team was in the field. Both stay now.
- With the bench always there, fielders brushed past teammates at the start of a half inning. They now leave one after the other, whoever is nearest to the opening first.
- Whoever is never seen in a play no longer gets a body, so fewer are built in a game. The most people in one picture went from 22 to 36, measured on whole games; no real phone tried.
- After a win in the field, fewer teammates come out to shake hands, since relievers are in the bullpen and not in the dugout as well.
- Held by `regressions/fullDugouts.test.ts`, which looks through every automatic replay and every angle of the Replay button in a complete game.

## 2026-12-22 — More ways to take a hit by pitch

- Asked by the owner: "Hit by pitch should have more reactions?", with real ones watched first. One openly licensed video of a hit batter and four photos were looked at frame by frame, next to written accounts.
- Nine reactions instead of two: over the ribs, a sore leg, the arm, walks it off, stares, hops, a knee, falls, fired up. `timeline/plunkReaction.ts` picks by where the ball gets him, its speed, the hitter's temper and a late, close game. Nobody publishes how often each happens, so the odds are our estimate.
- The ball hits what it reaches first at the height the engine recorded. Before, nearly all of them ended on the back leg.
- The ball drops beside him, or comes off a bone out in front. The catcher comes over to somebody who is down, the pitcher looks away, and home fans boo a hard one.
- Reviewed by three separate reviewers. They found a sideways jump three seconds after the hit, the wrong leg being nursed and a ball going through the front leg; `regressions/recordedPitches.test.ts` now holds all three.
- Left: he jogs to first without a limp, and the bat leaves his hand through the body on the way, as after any walk.

## 2026-12-22 — A catcher's mitt and shin guards

- The mitt looked like a biscuit. `scripts/broadcast/characters/mitt.py` now sculpts one at 1 mm: padding that folds at the heel, a pocket, a laced web between thumb and fingers, seams, and finger stalls on the back. It goes through the same steps as the scanned glove, so the detail ends up in the shared texture. Our own work, after no maker's model.
- Shin guards have three plates over the knee and channels down the shin.
- Clothes showed through a slit along the edges of the shin guards, chest protector and straps. `build.py` moves protection further off the clothes at a distance, and moved the plate outward but its folded rim upward. Both now move together.
- `renderer/characters/gear.test.ts` measures the edges, and fails on the old files.
- Smoother pants were tried at the same time and taken out: the owner was not sure about them. Downloads grow by 33 KB. Real phones not tried.

## 2026-12-22 — Fielders call for the ball

- Approved by the owner as a sample. "I got it!" and "Mine!" under a high fly, "You take it!" from a teammate close by, "One!" from the catcher on a slow ball with nobody on, and "He's going!" when a runner breaks. None at Fast, where they would run into the next play.
- `timeline/fieldCalls.ts` reads the finished script and only adds `player` cues. A claim needs the fielder within two metres of where the ball comes down, four for an infielder, early enough to finish before the catch, which everybody can see, so it doesn't follow the result.
- The reviews found the catcher giving results away by naming the base the throw would go to, players answering themselves, and answers running past the catch. Fixed, each with a test.
- 12 clips, 0.13 MB, four men. The first takes were yelled so high that a voice classifier heard 12 of 13 as a woman. The new ones were chosen from several rounds: median pitch 170 to 330 Hz, all heard as male.
- Whoever made them could not hear them. The owner has, on TV and from a seat, and approved them.

## 2026-12-22 — Hands on the bat

- Naftali saw fingers "all over the place" on the bat, a free hand that "looks broken", an index and a little finger that did not wrap, and bats going through hips. The old fit bent each finger by its own odd amount: one middle joint 28°, the next 81°, up to 14 mm from the handle.
- `scripts/broadcast/characters/grip.py` now lays the skin of every finger against the handle for four angles between handle and hand, and brings every tip past half way around it. Fingers take an eighth of a second to close or let go. The game goes from one to the next as a swing turns the bat in the hands (`rig.hold`). Hands that hold nothing hang in one relaxed curl, for everybody on the field.
- A free hand opens before it takes the bat, reaches round the handle and then closes; it used to pass through it half shut. Stepping in, a hitter taps the plate with one hand and the other joins as the bat comes up. With both on a bat that low, the top wrist had to fold back by 80°.
- Pitchers and fielders were compared with openly licensed film of professionals. The recorded men lean toward their throwing arm as they let go; `tipped` brings the trunk over to the glove side, which is what lifts the release from 1.5 to 1.8 m. The glove arm is no longer the recorded one (`gloveArm`).
- A ball in the throwing hand has two fingers over it and the thumb under it (`rig.holdBall`), for as long as `ballInHand` says there is one. It used to sit on the knuckles of a half-closed fist.
- A bat carried in one hand lies across the palm. Runners hold it up in front, and dejected hitters let it hang beside the leg. Before, it went up to 7 cm into a runner's legs in about a third of the pictures.
- The ear guard of a helmet is on the ear toward the pitcher. It followed the throwing hand, which was right-handed for every hitter; now `equipment.earFlap` says which ear, and runners keep the one they batted with.
- Batting gloves end in a cuff with a straight edge. The bat is round and has a proper knob; the file had eight ragged corners left of it. The dropped bat uses the same outline.
- Hair showed as black specks on helmets, because the picture began 30 cm from a camera that films from 60 m, and depth was too coarse to tell the two apart. It now begins at a twentieth of the way, 2.5 m at most (`renderer/scene/nearPlane.ts`).
- Held there by `renderer/characters/hands.test.ts`, `renderer/characters/turnedBat.test.ts`, `motion/closeOnBat.test.ts`, `regressions/ownBat.test.ts` and `renderer/scene/nearPlane.test.ts`.
- Adds 1.4 KB of finger angles to the compressed 3D code, and nothing else to download. Real phones not tried.

## 2026-12-22 — A left-handed reliever's glove

- A bug report: a left-handed pitcher had his glove on his left hand. Every reliever jogged in from the bullpen as a right-hander, and the picture keeps the body it built for a player. So a left-handed one threw left-handed with the glove on that same hand until he left the game. Starters were right.
- He now comes in with the arm the game gives him, and a body is only used again for the same glove hand. Held there by `regressions/gloveHand.test.ts`, which plays complete games and looks at everybody with a glove. No new downloads.

## 2026-12-22 — The league's mark on every uniform

- Players, coaches and umpires wear the BlipIt mark: a patch just under 8 cm wide on the right sleeve, a 3 cm one at the back of the cap, and a 4 cm sticker at the back of batting and catcher's helmets. The left sleeve and the fronts stay free for club logos.
- It is projected onto the bind pose (`renderer/characters/leagueMark.ts`), so a helmet reflected for the other ear never shows it reversed. The patch keeps its size on strong arms, where the sleeve is stretched to fit.
- One picture of 10 KB serves everybody. No extra draw calls; the cloth shader now reads 10 textures including the bones, of the 16 that phones allow.
- `leagueMark.test.ts` measures place, size, direction and what lies underneath, for twelve kinds of people at all three levels of detail. Not tried on real phones.

## 2026-12-22 — Feet that follow the shin

- Reported by the owner about the slides: "look like their feet broke". A pose gave a foot in the air the angle it would have on the ground, so it bent up to 74° in a dive and lay twisted by up to 109° under the runner in the other slides.
- A pose can now say how loose a foot is (`footLoose`): a loose foot hangs from its shin with the toes pointed. Used in the four slides and the fielder's dive, and carried along by the steps and push-offs that place feet.
- The resting legs lie on the dirt, and the toe that hooks the bag stays on it until the call.
- Tests: ankle limits, shoes out of the ground and the hooking toe in `timeline/slides.test.ts`; the dive, alone and in whole games, in `timeline/dives.test.ts`.

## 2026-12-22 — Highlights after the game

- **Watch highlights** on the final card, and **Highlights** under More, play five to eight of the game's best plays with the inning, score, scorebug and big screen as they stood.
- `highlights/bestPlays.ts` chooses: the biggest by `significanceOf`, with a bonus for runs and a bigger one for runs that tie the game or take the lead, always the play that put the winner ahead for good and the last one, at most two each of strikeouts, steals, walks and double plays, and no error, walk or grounder that brought nobody home. Plays are remembered in both views, so switching to 3D late loses nothing. A finished game loaded from a save has none.
- `highlights/buildReel.ts` turns them into clips for `Director.playClips`. They use the broadcast's own cameras at life speed, with the sounds of the field and the crowd and no announcers. The wipe is the one automatic replays use.
- The caption names the hitter first and the result only once the picture has shown it.
- After a reload partway, the label over the picture says that only later plays are included.
- A BMAD code review and a game review by others found the caption giving plays away, tying runs left out, and stray shouts on the big screen between clips. Fixed.
- Nothing is recorded or stored: each play is acted out again from its event.
- Tested over whole games on several seeds, and in the browser with a full managed game and its highlights on five screen sizes. Real phones not tried.

## 2026-12-22 — Tap to show or hide the controls

- A tap or click on the picture hides the playback and view buttons at once, and another brings them back, on television, in a seat and in free view. Before, it only brought them back.
- The score, cards, captions, waiting decisions and open panels never leave with a tap. Dragging, scrolling and pinching are no taps, and leave the buttons as they are.
- Paused, the buttons still never leave by themselves, but a tap hides them.
- The change comes with the click, after the finger is up, so a tap never presses a button that has just appeared.
- A tap during an automatic replay goes back to live, as before, and hides nothing.

## 2026-12-22 — Swings that match measured hitters

- The swing was compared with twelve adult hitters measured by Escamilla and others ("A comparison of age level on baseball hitting kinematics", Journal of Applied Biomechanics, 2009). Ours had a soft front leg, a back leg that hardly drove, bent arms at contact, a slow bat and a stop at the end.
- Now, in every stance and for a ball hit up the middle, knees, elbows, hips and shoulders at landing and at contact are within two standard deviations of theirs. Pulled, low and high balls move the trunk and hands away from that on purpose. The front foot lands 0.07 s before the hands go, contact comes 0.14 s after that, and the bat meets the ball at 24 to 34 m/s. `motion/batting.test.ts` holds it there.
- The bat slows down gradually and ends over the front shoulder, behind the back. A third of hitters let the top hand go while the bat is still moving, and run or recover from there.
- After a miss the body starts to unwind as the bat comes to rest. It used to hold the finish for about half a second.
- A hitter who takes the pitch strides the same way as one who swings, to within 3 cm, so the stride doesn't give the decision away.
- Both wrists stay straight while a hitter waits, loads and starts the swing. The lower one was bent 44° and the upper one 65° in the stance, because every hand on the bat was pulled down and away from its forearm. That pull now only acts when the bat runs nearly along the forearm, where the wrist would otherwise flip.
- The bat no longer cuts into the helmet or the shirt while a hitter loosens up, twists or resets between pitches. It goes round in front of the face instead.
- Found by tests over whole games on the way: a pitcher who covered first started again from the rubber and twisted, and a hitter on a home run trotted through the edge of the first baseman. The pitcher now sets off once, and infielders step back for a trot.
- The practice swing beside the box no longer lengthens breaks between innings: 29.0 s to 26.9 s on average over a simulated game. It shows only when there is time for it.
- The paper's numbers are used as limits in a test; none of its text, pictures or data files are included. No download added.

## 2026-12-22 — Slides and dives that fit the play

- Runners now have four ways into a bag: feet first and staying down until the call, a pop-up slide, a hook slide away from the tag, and a headfirst dive with a hand kept on the bag. Before this every slide was the same feet-first one.
- What is known as the ball is hit decides which are possible (`slidesAgainst` and `chooseSlide` in `timeline/baserunning.ts`): feet first on a force, a dive, a hook or feet first against a steal's tag, anything on other throws, and no pop-up at home. Safe or out plays no part, because the slide comes before the call. Stable text about the play picks one, never the game's random numbers. The runner reaches the bag at the same moment as before.
- On a steal the tag goes on whatever reaches for the bag, a hand or a foot.
- The hook is only used by those who move right-handed. Only a left-handed batter stretching a hit slides mirrored, and the hook would take them into the tag.
- Fixed with it: both legs up in a V on the feet-first slide, knees up to 6 cm under the dirt in the dive, slides that stopped just outside third base and beside home plate, and, at the quicker speeds, a runner who jumped back almost 4 m when the next play began during the slide.
- The game has no pickoff throws, so there is no dive back to the bag.
- Reviewed with the BMAD code review and a game review, which found the slide giving away the call, a diver tagged after letting go of the bag, and a hook that began with a hop. A second round found a catcher who glided after a pitch, a diver who got up on hands in the air, and slides on steals that changed with the speed.
- No download added.

## 2026-12-22 — Celebrations

- Home runs: a short greeting at the plate, a few seconds of jumping about for four runs, then everybody goes in and the high fives are in the dugout. Nobody comes out on the field. Walk-offs: the whole team piles on. Wins in the field: pitcher and catcher shake hands, then two files pass with a slap for everybody. The losing side hangs its heads and walks in.
- All of it is recorded human movement (67 KB); the hand-keyed cheer, high five and sulk are gone.
- Everyone leaves and enters the dugout through the gaps in its rail, and people on the move walk round each other.
- `scripts/broadcast/motion/play/shoot.mjs --sound` films a planned play with its stadium sound.
- After the owner's first look: everyone who scores treads on the plate in stride instead of stopping short and turning; high fives on the move use the recorded arm, elbow and hand (`motion/borrowArm.ts`); routes round corners that sit close together no longer go back for one frame.
- Reviewed with the BMAD code review (three reviewers) and a game review; findings and what was left are in PR 323.
- Tested over whole games in `timeline/celebration/celebration.test.ts`. Real phones not tried.

## 2026-12-22 — Smoother running, arms and substitutes

- Jog and run come from recorded people. Runs push off from where the feet stand, and a foot comes down on every bag.
- Arms swing from the shoulder between movements instead of moving in a straight line through the chest.
- Hips come down for a push-off gradually. They used to drop for a single frame at each stride, which looked choppy.
- People lean by the way they travel, never by the way they face.
- Pinch hitters stroll out of the dugout on their own side of the bat and take a practice swing.

## 2026-12-22 — Pitch speeds

- In games on the new engine the score box has a line with the last pitch, "94 mph Fastball", on every size of screen. The lower-left card then leaves the name out.
- It appears when the ball gets to the plate (`thrownAt` in the play script, `thrown` in the Director's snapshot), before the outcome, and says nothing about it. It stays until the next play begins, which clears a left-handed batter's bat on small phones and makes the same speed twice in a row look like two pitches. At Fast it stays until the same batter's next pitch gets there, or it would be gone in under a second. A replay shows the speed of the pitch in it. On phones it makes way for a manager decision or an open panel, and at the final it goes.

## 2026-12-22 — A pregame before the first pitch

- A new game opens with a pregame: the stadium's welcome, the announcers' welcome, both starting pitchers, both batting orders with positions, and "play ball". 92 s at Realistic with the orders read out, 52 s when nobody can be heard reading them (not recorded yet, or the announcers muted), 24 s from a stadium seat, about 34 s at Brisk (cards only) and 4 s at Fast (title only). None at Instant.
- `timeline/pregame.ts` owns the order and timing (`RUNDOWN`). It is a play script like any other, played by the Director before the first event (`introduce`), so cards, cameras and words share one clock. The cards moved from the queue's own timers to the script (`PlayScript.boards`).
- "Skip intro" ends all of it and nothing else: the first pitch is played in full, and a quick second press is ignored. A game with a pitch already thrown never gets one, and neither does a game this device has already introduced (the last 30) (`director/introduced.ts`).
- Substitutions and pitching changes can be made during it, without pausing. A player who comes in before his introduction is simply part of it. One who comes in later is still shown and announced before the first pitch.
- A quicker pace or a seat in the stands shortens it at once.
- The words are ready and not recorded yet. An order is read whole or not at all; `canReadLineups` decides beforehand, so the long version starts by itself once the recordings are in.
- Lineup cards go three hitters at a time, at the speed an order is usually read. Wide stages show all nine and light up those three; every other stage shows the three, so there is room for positions.
- Reviewed with the BMAD code review and an independent game review. From them came substitutions during it, the guard against a double tap, the shorter versions, positions on every screen and more varied replies from Josie. Left for later: lineups on the stadium's big screen, and a score box that waits for the first hitter.
- Followed later by both teams loosening up, above. To come: the starters in the bullpens.

## 2026-12-22 — More TV graphics

- Opening title with the starting pitchers, both lineups, the line score at every break, "Due up", and career numbers on a hitter's first trip (and beside a new pitcher on wide screens).
- They run through the existing queue (`components/graphics/`), in the same corner, 66 px tall at most. The opening shows only before the first pitch (its timing has since moved to the pregame, above). At a break "Due up" stands in for the matchup card.
- Boards and career numbers make way for a manager decision and carry on after it. A shift or substitution during the opening or a break is shown first, then the boards it interrupted, with the new player in them. Brisk drops the first hitter's career card from the opening, because the first pitch comes sooner; Fast keeps only the title and the line score.
- Career numbers come from finished games on this device, without the current one. Averages need the career page's minimums, 20 at-bats or 10 innings.
- No download added. Nothing animates opacity or transform.
- Reviewed with the BMAD code review (three independent reviewers) and a game review as designer, player and QA. The points above about manager moves came from it, as did "Mid 3" in the line score, wider columns for extra innings and as much of the first name as tells two namesakes apart. A second game review, by the game review skill, found lineups cut off on upright tablets; positions now show on wide screens only, so names fit. Left for later: starters' ERA on phones, the dugout shot matching the lineup shown, and Skip clearing the opening without the first pitch.

## 2026-12-22 — Pinch runners

- Replacing the player on a base is now its own play event, `pinch_runner`, with the base. It was reported as a pinch hitter, so the card said "Now batting" and someone walked out with a bat.
- The new runner jogs from the dugout to the bag, the old one makes room and jogs off, and the card names both and the base. Brisk and Fast pick the runner up part of the way out.
- The booth has its own words for it. They are not recorded yet, so with the recorded announcers the change is shown without a call.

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
