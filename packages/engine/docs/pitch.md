# How a pitch works

> Part of [`@blipit/engine`](../README.md). What happens after contact is in [How a play works](play.md).

A pitch moves through phases (`Phase` in `src/contract/game.ts`). A game can be saved and stopped at each of them.

```mermaid
flowchart LR
  between["between<br/>managers decide"] --> set["set<br/>pitcher chooses"]
  set --> delivery["delivery<br/>pitch is thrown"]
  delivery --> flight["flight<br/>batter chooses"]
  flight --> plate["plate<br/>call or contact"]
  plate -- "in play, a steal,<br/>or it got away" --> live["live<br/>see: a play"]
  plate -- "nothing else to play" --> dead["dead<br/>ruled"]
  live --> dead
  dead --> between
  dead -- "game over" --> final
  between -- "intentional walk" --> dead
```

The steps are in `src/steps/pitch.ts` and `src/steps/advance.ts`.

## 1. The pitcher chooses

`pitcherBrain` (`src/brains/plate.ts`) picks a kind and a target. There are seven kinds: fastball (the four-seam one), sinker, cutter, slider, curveball, changeup, and splitter. It goes by:

- **What this pitcher throws.** `arsenalOf` (`src/people/arsenal.ts`) gives each one three to six kinds and how much they lean on each. It follows from the player's name alone, so it stays the same in every game and season and nobody stores it. A player who gets another name throws other pitches. The id won't do, because the teams that come with the app get new ids on every device, and so does an imported copy.
- **The count.** Behind in the count means more fastballs in the zone. Ahead means more pitches to chase, just off the zone.
- **Which hand** each of them uses. A same-side batter sees more sinkers and sliders, an opposite-side one more changeups and splitters.
- **Velocity.** Hard throwers use the fastball more.
- **What this batter has seen.** A pitch that just got a swing and a miss is likelier to come back. Otherwise the pitcher changes the kind, the side, and the height.

## 2. The ball is thrown

`throwPitch` (`src/physics/pitch.ts`) turns the plan into a flight: speed, time to the plate, and two spots.

- `spot` is where it truly crosses. Control decides how far that is from the target.
- `seen` is where the batter thinks it will cross. Movement makes the two differ more, and a batter with good contact reads it better.

Each kind has its own row in the tables at the top of the file: how fast it is, how much higher it looks than it ends up (a sinker is beaten into the ground for that reason), how hard it is to read, and how hard to time.

A tired pitcher is worse. The number of pitches thrown (stamina sets when that begins to tell) counts together with how rested the pitcher started the day (`condition` in the team sheet, which a league sets).

## 3. The batter swings or takes

`batterBrain` sees only `seen`, the count, and the manager's sign, never `spot`. It decides whether to swing, where to aim, and when. The team's strategy (`TEMPER`) and the batter's contact shift how far off the zone they chase. The timing comes from `guessArrival`.

## 4. Miss, foul, or contact

`swingAt` (`src/physics/swing.ts`) compares where and when the bat came through with where and when the ball was:

- Too far off: a miss. Off by a little less: a foul.
- Otherwise the ball leaves the bat with a speed, an angle, and a direction. Over the ball drives it down, under it lifts it. Early is pulled, late goes the other way. Power adds speed, and so does a faster pitch, by about 0.18 for each unit when it is hit flush. The team's strategy (`STYLE`) trades contact for speed: Power hits the most home runs and strikes out the most, and no strategy wins more than another.

**There is no roll for a hit or an out.** The fielders decide that. A ball hit high into foul ground is played too, because someone may catch it. Bunts are simpler: `buntAt` rolls whether it is missed, fouled, or put down.

## 5. The call

On a pitch that wasn't swung at, `umpireSeesStrike` (`src/physics/umpire.ts`) calls what the umpire sees. Close pitches can be called wrong. `setup.umpires.plate` says how often, and which way the mistakes lean; without it, the umpire is average. The `call` event says whether the call was `correct`.

A taken pitch can also hit the batter. Any other pitch that isn't fouled off or put in play can get past the catcher (`getsAway`), except ball four.

## Where the numbers are

Tables and constants sit at the top of the file that uses them. They are tuned against major league rates, so change them together with `src/testing/rates.test.ts`, `src/steps/pitching.test.ts`, and the season check in `src/testing/majors.ts`.
