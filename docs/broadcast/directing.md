# How the 3D broadcast is shot and cut

The picture follows the way real baseball telecasts are directed. This page says what we took from
where, and which file holds it.

## Sources

- The baseball and softball camera plan Kansas State's crew uses for its ESPN games, five cameras
  with the duties of each. Read in full. It is under Key Resources on
  [K-State HD.TV's baseball page](https://www.kstatesports.com/sports/2022/1/13/k-state-hdtv-crew-baseball).
- ESPN's
  [school productions manual](https://obo.uni.edu/sites/default/files/rfq/attachment_b_-_espn3_school_productions_broadcast_manual.pdf)
  lists the same five places. Seen as a search summary.
- Published interviews with New York Mets directors Bill Webb and John DeMarsico, and the WBSC
  Host Broadcasting Manual. Seen only as search summaries, because this environment cannot open
  those sites, so nothing here rests on them alone.

No footage was fetched or traced.

## Where the cameras are

`renderer/cameras/stations.ts` lists them. All stand outside the field of play and use long
lenses (down to 0.45°), which is what flattens distances and softens the background.

| Camera           | Place                                  | What it is for                                    |
| ---------------- | -------------------------------------- | ------------------------------------------------- |
| Center field     | Beyond second, toward left field       | Every pitch                                       |
| Tight center     | Next to it                             | Faces at the plate                                |
| High home        | Press level behind the plate           | Every ball in play                                |
| High first/third | Front of the upper deck                | Outfielders, and the main replay angle            |
| Low first/third  | Wells at the ends of the dugouts       | Batter, pitcher, runners, dugout across the field |
| Low home         | In the wall, to one side of the umpire | Pitcher's face                                    |

`casting.ts` picks one for each picture as a director would from a row of monitors: it sees the
face, nobody stands in the way, and it is not the camera already on the air. `operator.ts` and
`CameraRig.ts` move it by hand: slow corrections, a little breathing, and a cut instead of a swing
of more than one and a half picture heights.

## When to cut

`timeline/coverage.ts` and `timeline/direction.ts`.

- Back on center field three seconds before the pitch, whatever comes next. A steal starts on the
  same picture as any pitch, so the cameras never give it away.
- A batter's first close-up shows him head to toe and closes in to the waist.
- With a runner on second, the first pitch to a batter opens wide enough to include him.
- Between pitches a picture lasts four seconds or more, and leaves pitcher and batter only for a
  reason: a runner, the dugout, a tense face.
- On contact, high home follows the ball; then the fielder going after it until he has it; then
  the runner.
- The cut to the fielder goes by how long the ball stays up, which everybody can see, and never by
  how the play ends. A cut that only came on hits would give them away.
- The camera on a pitch does not move before bat meets ball, not even on a foul.
- When a runner has to slide on a batted ball, a cut to that base a second before he gets there,
  safe or out, even while the ball is still on its way. If the camera behind the plate had the ball,
  the base comes from a high corner across the field, so that no camera seems to jump.
- After an out, the fielder who made it.
- During a home run trot by the home side, sometimes (four in ten) one look at the big screen while
  it celebrates, except on Fast, which has no time to come back to him. The hitter stays the main
  picture.
- Celebrations at the plate, on the mound and in the dugout (`gathering`, `greeting`) come from the
  low camera across the field. `casting.ts` knows that a dugout hides whoever walks in beside it.
- Never two crowd pictures in a row.

## Replays

`director/replays.ts` picks the plays, `director/Director.ts` shows them. Home runs, extra-base
hits, steals, big outs and some strikeouts come back in slow motion from a camera that was not on
the air, nor right beside it. Plays at first and third are seen from across the field, because the
net in front of the near seats would cut through the picture. A band with the BlipIt logo sweeps across to
cover the cut, unless the viewer prefers less motion. On TV a small white logo also stays in the
top right corner; from a seat or on radio there is none.

A replay never comes from a camera that had the play live. A base seen live from above is shown
again from eye level where a low camera has a clear view of it, and a catch in the outfield from the other corner.

A dive or a leap that gets somebody out always comes back at the realistic pace, however small the
moment: from 1.5 seconds before the ball is in the glove until 1.3 seconds after. Dives are seen
from a low camera, close on the fielder, and leaps from high up, where there is room above him.
If a teammate would stand in the way, it is seen from high up. When the stop led to a double play or
an out that matters, that follows. One that got nobody out isn't shown for its own sake.

They never run while a manager has to decide, at Fast or Instant, in a camera the viewer picked,
while the page is hidden, or for the end of the game. Any press ends one, and still does what it normally does. "Show replays
automatically" in the settings turns them off.

### Close pitches

`closePitch/closeLook.ts` decides which taken pitches the announcers find close. Each of them judges
the pitch by eye, so either can be wrong about a call that was right, or the other way round. It
needs what the new engine records (where the pitch crossed, apart from the call), so games on the
older engine have none of this. None of it changes the game, and the same game has the same talk.

- **A glance:** the strike zone, the way of the pitch and where it crossed appear over the live
  center field picture for a moment after the call. An amber disc touched the zone, a green ring did
  not. About 35 a game.
- **A replay with a discussion** (`closePitch/breakdown.ts`): a tighter picture from center field
  (`plate_zone`), the pitch slowly on its way, then a still of a few seconds at the zone. First the
  announcers say what they thought, then what the picture shows. Close calls that end an at-bat
  always get one, other close calls now and then, and so does a third strike swung at far off the
  plate. About 14 a game; Brisk keeps the ones that ended an at-bat. A call whose replay is not
  shown (at Fast speed, or with replays off) gets the glance instead.

Unlike other replays this one doesn't wait for the play to end: about two seconds after the call the
picture cuts away, and the play goes on unseen, but the game only takes note of its end once the
replay is over, so no question to the manager can come up in the middle of one. The rules above hold for it too: a manager's
decision comes first, and any press ends it. The zone belongs to the directed television cameras,
so a viewer in a seat or with a camera of their own never sees it.

## What keeps it this way

`regressions/telecast` measures whole games on upright and wide screens: how long pictures last,
center field on every pitch, no camera on the grass, no frozen camera. `regressions/blocked`,
`regressions/cameras`, `renderer/cameras/clearView`, `director/replays`, `closePitch` and `renderer/zone` cover the rest.

## Through somebody's eyes

None of the rules above apply there. A player or umpire looks at what they could see themselves:

- the pitcher or the plate until the ball is hit, then the ball
- a throw that comes to them, also between plays
- the way ahead while they run, or walk off once somebody has the ball
- the hitter on the way round, once a home run is in the stands

`renderer/eyes/attention.ts` decides where they look, and `EyesView.ts` how calmly the picture follows. When the person
has left the field, the view turns back to it until the next one comes. Replays go back to the television cameras.

The viewer can't turn or zoom this view, because they have no eyes of their own in it. `TurnAttempts.ts` notices when they
try, and `EyesBar` then says why and offers a seat, where they can look around.
