# How a play works

> Part of [`@blipit/engine`](../README.md). What comes before contact is in [How a pitch works](pitch.md).

A play begins with contact, with a runner who left on the pitch, or with a pitch that got away. From then on the ball is live, and time moves in ticks: 50 a second.

## One tick

`stepPlay` (`src/steps/play.ts`) does this for every tick:

1. **Look and decide.** Every fifth tick, and at once when something happens, each player looks at the field and picks an intent.
2. **Move.** `tickPlay` (`src/referee/play.ts`) moves fielders, runners, and the ball by those intents.
3. **Rule.** Catches, tags, forces, and touched bags are settled where they happen, each with an event.
4. **Is it over?** Yes after the third out, when the ball left play, or when the ball is held and no runner has anywhere to go for ten ticks. A play that runs for 30 seconds is stopped, with a `stopped` event. That should never happen.

## The ball

`battedPath` (`src/physics/ball.ts`) works out the whole path at contact, with drag, lift, wind, temperature, bounces, and walls. Throws and loose balls have a path of their own. Any tick can be read from the path, so a skipped game and a watched one see the same ball.

## The players

Brains are in `src/brains`. They get a view of the field (`view.ts`) with no dice in it, and nothing that a player couldn't see, such as that a throw is about to go wrong. `readPlay` works out what all of them read from it: who gets to the ball, who covers which bag, who backs up, who takes a relay.

- **Fielders** (`field.ts`) can go, cover, throw, hold, dive, or leap. The one with the ball weighs each runner: the chance of an out, and what that out is worth.
- **Runners** (`run.ts`) can advance, hold, or retreat. They compare their own time to the next bag with the ball's, and ask for more or less room depending on the bag and the outs. They tag up, freeze on line drives, and run on contact with two out.

Choices that aren't routine, such as a dive, tagging up, or trying for an extra base, become a `chose` event with the reason and the chance the player saw. A throw home counts as one too.

Ratings become speeds, reaction times, and chances of a mistake in `src/people`.

## Mistakes

A fielder can drop a ball or throw it away. A dive or a leap can come up empty, which is `missed` and never an error. Every mistake carries the effort of the chance: `routine`, `running`, `dive`, or `leap`.

## The ruling

`ruleOnPlay` (`src/referee/ruling.ts`) looks back once the play is over and decides what the official scorer would: hit, error, fielder's choice, or sacrifice, which runs count, which are earned, and who batted them in. Only a mistake on a routine chance can be an error, and only when it cost something.

The game then stands at `dead`, with the ruling in `game.phase.ruling`. The next step puts it on the scoreboard and emits it in the `playOver` event.

## Steals

The chance shown to a manager is a formula (`stealChance` in `src/steps/forecast.ts`): the pitch, the release, and the throw against the runner's lead and speed. The computer goes by the same number. It doesn't follow by itself when running, throwing, or tagging changes: `steals.test.ts` runs the real race many times and fails when the two drift apart.

## Tracks

With `setup.tracks` on, `playOver.track` has everyone's place every five ticks, in centimetres, for a picture. Leave it off for games that nobody watches.

## Rules without a play

`src/referee/rules.ts` has the rules that need no movement: the count, the dropped third strike, the infield fly, and when an inning or a game ends. `scenes.test.ts` next to it sets up single plays by hand, which is the quickest way to test a ruling.
