# Reported picture and movement bugs, and what keeps them away

Every picture and movement bug that Naftali or a review reported has a test that measures it. The tests in
`packages/broadcast/src/regressions/` film complete simulated games and measure positions, speeds
and timing. Every one was run on the version that had the bug, and failed there.

They must hold for any game, not only for the ones they usually film, because every change to the
odds deals each seed another game. `BROADCAST_SEED=1000 yarn test packages/broadcast/src` runs them
on other games. A test that needs a certain kind of play takes games with `playUntil` or
`filmUntil` until it has seen enough of them.

Some numbers still find rare flaws in the picture, such as a foot twisted for a few frames when
somebody turns right round (3000, 5000 and 20000 do). Fix the picture; don't loosen the test.

| Reported                                                | Test                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| Pitch and mitt not where the game says it went          | `regressions/pitchLocation`                                      |
| Ear guard of a left-handed hitter on the wrong ear      | `regressions/helmets`                                            |
| Left-handed reliever with the glove on his left hand    | `regressions/gloveHand`                                          |
| Pitcher throws toward second                            | `regressions/pitching`, `timeline/facing`                        |
| Pitches, throws and the crouch look keyed by hand       | `regressions/throwing`                                           |
| Pitchers let go at waist height, glove in the face      | `regressions/throwing`                                           |
| First baseman has their back to the throw               | `regressions/throwing`                                           |
| Backhand drops to a knee; side steps cross the feet     | `regressions/sidesteps`                                          |
| Ball hangs between glove and hand, or outside the glove | `regressions/hands`                                              |
| Catcher's wrist folds back; throws through the batter   | `regressions/hands`                                              |
| Fielders look away from a grounder as they reach it     | `regressions/hands`                                              |
| Throw on a steal goes past behind the fielder           | `regressions/tags`                                               |
| Catcher holds the mitt upside down on low pitches       | `regressions/fieldwork`                                          |
| Double play thrown with the back to first               | `regressions/fieldwork`                                          |
| Catcher pops up to throw; hips jump into a tag          | `regressions/fieldwork`                                          |
| Runs end frozen with a foot in the air                  | `regressions/fieldwork`                                          |
| Heel folds under the foot as a run ends                 | `regressions/fieldwork`                                          |
| Outfielders brake before a running catch                | `regressions/fieldwork`                                          |
| Front foot flicks across in a double-play turn          | `regressions/fieldwork`, `regressions/pivots`                    |
| Drawn bat short of an outside pitch                     | `regressions/clipping`                                           |
| Play over with a throw still in the air                 | `regressions/fieldwork`                                          |
| Out at first without a foot on the bag                  | `regressions/fieldwork`                                          |
| Ball back to the pitcher goes through a runner          | `regressions/fieldwork`                                          |
| Tag on a steal reaches behind the back                  | `regressions/tags`                                               |
| Pitcher lands above the dirt of the mound               | `timeline/smoothness`, `regressions/pitching`                    |
| Catcher's sign hand in the thigh, signs cut off         | `regressions/ownBody`, `regressions/pitching`                    |
| Hand closed on a ball that is not in it                 | `regressions/grip`                                               |
| The ball is a plain white circle                        | `regressions/ballSpin`, `renderer/scene/baseball`                |
| Ball goes through the glove                             | `regressions/glove`                                              |
| Ball clips in the glove, off the bat and on the ground  | `regressions/clipping`                                           |
| Pitch thrown while the last runner is leaving           | `timeline/fieldReady`                                            |
| Batter's bat disappears and comes back                  | `timeline/equipment`                                             |
| Everyone stands in a semi T-pose                        | `regressions/waiting`                                            |
| Stiff between plays                                     | `regressions/waiting`                                            |
| Hopping run                                             | `regressions/running`, `motion/motion`                           |
| Pitcher turns without moving their feet                 | `timeline/footing`                                               |
| Runners stop dead at first                              | `regressions/running`                                            |
| Walked batter is not shown walking                      | `timeline/walk`, `regressions/reported`                          |
| Game stops for good between innings                     | `regressions/stuck`, `e2e/tests/broadcast-games`                 |
| Nobody in the picture on long hits                      | `regressions/reported`                                           |
| Zippy cameras, lens snapping back after a foul          | `regressions/cameras`, `renderer/cameras/cameraWork`             |
| Next batter runs in and spins round                     | `regressions/arrivals`                                           |
| Legs jump when leaving the box                          | `regressions/arrivals`                                           |
| Home run replay shows the sky or an empty field         | `regressions/cameras`                                            |
| Empty dugouts                                           | `regressions/cameras`, `regressions/reported`                    |
| Empty dugouts and bullpens in replays                   | `regressions/fullDugouts`                                        |
| Scoreboard cut off on an upright phone                  | `regressions/cameras`                                            |
| Runs with the knees up at the hands                     | `motion/motion`, `timeline/limbs`                                |
| Knees in the air as a run or jog begins                 | `regressions/running`                                            |
| Run jolts on every left step                            | `motion/running`                                                 |
| Feet skid as the first steps become a run               | `regressions/running`                                            |
| Knee flies out to the side at the bag                   | `regressions/running`                                            |
| Runner sets off faster when a liner will be caught      | `timeline/catches`                                               |
| Two infielders on one spot behind second                | `timeline/catches`                                               |
| A second elbow as the batter drops the bat              | `regressions/arms`                                               |
| Arms flung straight at full speed                       | `regressions/arms`                                               |
| Elbows of a runner swing up level with the shoulders    | `regressions/arms`                                               |
| Leg breaks at a bag                                     | `timeline/limbs`                                                 |
| Substitute walks on like a robot                        | `timeline/arms`, `timeline/afterSwing`                           |
| Arms glitch round the body in a swing                   | `timeline/arms`, `timeline/poseBlend`                            |
| No dives, jumps at the wall or tagging up seen          | `timeline/catches`                                               |
| Fielder stands with the ball, then throws too late      | `timeline/catches`                                               |
| Choppy movement, arms in odd directions                 | `timeline/smoothness`, `timeline/poseBlend`                      |
| Fingers all over the place on the bat                   | `renderer/characters/hands`                                      |
| Bat goes through hips and legs                          | `regressions/ownBat`, `motion/closeOnBat`                        |
| Black specks on helmets                                 | `renderer/scene/nearPlane`                                       |
| Dropped bat changes hands                               | `renderer/scene/LooseBat`                                        |
| Pixelated picture                                       | `regressions/picture`                                            |
| Blank frame when the picture changes size               | `regressions/picture`                                            |
| Picture freezes as the loading bar goes away            | `renderer/scene/rehearsal`                                       |
| Free view leaves the park, no way back                  | `renderer/cameras/FreeCamera`                                    |
| Hats float, helmets clip                                | `renderer/characters/headgear`                                   |
| Fans' hands come off, people in the aisles split        | `renderer/ballpark/crowd/joined`                                 |
| Seats end at an open edge with no railing               | `renderer/ballpark/railings`                                     |
| Umpire heard but no signal seen                         | `regressions/umpires`                                            |
| Someone else's back in a close-up                       | `regressions/blocked`, `renderer/cameras/clearView`              |
| Cameras perfectly still, too many cuts                  | `regressions/telecast`                                           |
| Page cannot scroll, controls cut off on phones          | `e2e/tests/broadcast.spec.ts`                                    |
| "FINAL/10" touches the score on phones                  | `e2e/tests/broadcast.spec.ts`                                    |
| Picture-in-Picture squished on an Android phone         | `floating/useFloatingWindow`                                     |
| Radio stops with the phone locked or in another app     | `lockScreen/useLockScreen`                                       |
| The same in a continued game, before anybody has spoken | `recorded/recorded`, `e2e/tests/broadcast-watch`                 |
| Second score cut off in the phone's player              | `lockScreen/lockScreenText`                                      |
| Changing quality during a play gives it away            | `hooks/useHeldBack`                                              |
| Nobody in the bullpen; new pitcher out of nowhere       | `regressions/bullpen`                                            |
| Announcers stop inside a word ("Price is aboa-")        | `booth/recorded/endings`                                         |
| View through somebody's eyes shakes or whirls round     | `renderer/eyes/eyes`                                             |
| A player's view can be dragged, or looks the wrong way  | `renderer/eyes/eyes`                                             |
| Players walk through or stand inside each other         | `timeline/keepApart`                                             |
| 3D shows another play than the text tells               | `regressions/sameStory`                                          |
| Big screen makes watching from a seat choppy            | `renderer/seat/LiveFeed`, `ballpark/crowd/crowd`                 |
| Coaches without names, teammates in the same number     | `renderer/scene/shirts`                                          |
| Fans' legs and backs go through seats                   | `renderer/ballpark/crowd/seated`                                 |
| Fans' hands hover, claps miss, phones held oddly        | `renderer/ballpark/crowd/seated`, `crowd/joined`                 |
| A viewer sits inside a fan                              | `renderer/ballpark/crowd/clearance`                              |
| Fans all built alike, or a belly through a chair        | `ballpark/crowd/builds`, `crowd/seated`                          |
| The same face three times near a seat                   | `renderer/ballpark/crowd/neighbours`                             |
| Eyes in a seat zoom like a telescope                    | `renderer/seat/SeatView`                                         |
| A dropped bat after a walk is followed as a hit         | `renderer/seat/SeatView`                                         |
| Walt stops in the middle of "Lined to right field"      | `booth/recorded/endings`                                         |
| "Here comes the runner!" after the slide                | `booth/writer/writer`, `booth/conductor`, `timeline/buildScript` |
| A diving catch is called like a routine out             | `timeline/greatPlay`                                             |
| A runner tags up and Walt only calls the catch          | `booth/writer/advances`                                          |
| "Double play!" two seconds after the first out          | `timeline/outCalls`, `booth/writer/outs`                         |
| Runner who rounds a bag settles back on it              | `regressions/backOnBag` (earlier and new engines)                |

## Only a person can judge

A test can say that something moves, joins up and stays in the picture. It cannot say that it looks
right. Look at these on a real screen after every change to people or movement:

- whether faces and skin look like real people, and whether the faces show emotion
- whether the players' movement still feels robotic
- how fingers sit around the bat
- whether clapping looks natural
- whether the view through a player's eyes makes anybody queasy

The photo booth (`docs/e2e-testing.md`) puts still pictures from before and after a pull request side
by side. It shows no movement.

## Adding one

Write the test before the fix, and see it fail. Film a whole game with `filmGame`: several of these
bugs showed in fewer than one play in a hundred.
