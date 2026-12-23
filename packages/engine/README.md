# `@blipit/engine`

One baseball game, pitch by pitch. Every player decides and moves, and the result follows from that. It never rolls "single" and then makes up a play to match.

> **Status:** this engine is replacing the one in `src/features/gameplay/context/`. Where the app uses it today is described in the [architecture page](../../docs/architecture.md#the-new-engine-behind-a-hidden-switch). What is left to build is in the [requirements](../../_bmad-output/planning-artifacts/new-engine/prd.md).

- [How a pitch works](docs/pitch.md)
- [How a play works](docs/play.md)
- [Who decides](docs/decisions.md): managers, players, questions, and orders

## What it is for

It takes two team sheets, the rules, and a seed, and plays the game: pitches, swings, calls, the ball in flight, nine fielders, the runners, the rulings, the box score, and the decisions of both managers. The same setup and the same answers give the same game on every device.

It knows nothing about seasons. A league's schedule, standings, and rest between games are in [`@blipit/league`](../league/README.md).

## What it must not do

ESLint checks these rules (`eslint.config.mjs`):

- **Import nothing from outside `packages/engine/src`.** No app code, no other package, no library.
- **Use no page, storage, clock, or network.** Times and IDs come in with the setup.
- **Never call `Math.random()`.** Chance comes from `draw()` in `src/random`.
- **Never use `Math.sin`, `Math.exp`, `**`, and the like.** Browsers can differ in the last digit, and then the same seed gives two different games. Use `src/math`.

Two more rules that no tool checks:

- **No wording.** Events hold facts. The app writes the play-by-play.
- **Nothing beside the events.** The box score, the screens, and the 3D picture read the event list, so a new fact has to become an event.

## How to use it

```ts
import { advance, createGame, keepUp, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";

// A ready-made game between two average teams. The app makes its own `Setup`.
let running = startRunning(createGame(testSetup(42)));

// Move the game on by one pitch.
running = keepUp(running, advance(running.game, { until: "pitch" }));
console.log(running.current.map((event) => event.type));

// Play the rest. Nobody holds a seat, so the computer decides everything.
running = keepUp(running, advance(running.game, { until: "final" }));
console.log(running.book.teams[0].runs, running.book.teams[1].runs);
```

| Function                                          | What it does                                                                                                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createGame(setup)`                               | A game before its first pitch. Throws when a team sheet or the plate umpire is wrong, or a player is on both teams.                                                                                         |
| `advance(game, { answer, orders, until })`        | Moves the game on and returns `{ game, events }`. It stops at `until`, or sooner when a person has to answer. It never changes the game passed in.                                                          |
| `startRunning(game)`, `keepUp(running, advanced)` | Keeps the game, its box score, and the events of the current half inning together. `closed` has the half innings that ended in that step, for the app to file away. Adding the same step twice is harmless. |
| `saveGame(running)`, `openSaved(saved)`           | See [Saving](#saving).                                                                                                                                                                                      |
| `openBook(setup)`, `writeBook(book, events)`      | The box score alone, made from events and nothing else.                                                                                                                                                     |
| `workloads(book)`                                 | Who pitched, how many pitches and outs, and who started. A season uses it for rest.                                                                                                                         |
| `readySpots(game)`                                | Where the fielders wait for the next pitch, in metres, shifted or not. For a picture between two pitches; everything that happens during one is in the events.                                              |
| `sheetProblem(sheet)`                             | What is wrong with a team sheet, or `null`.                                                                                                                                                                 |
| `seatKey(seat)`                                   | A seat as text, as listed in `game.held`.                                                                                                                                                                   |

`until` is `"now"` (take the answer and orders, don't move), `"tick"`, `"phase"`, `"pitch"`, `"half"`, or `"final"`.

**Ratings** run from -20 to 20 around an average player at 0. The team editor uses 0 to 100, so whoever makes the team sheet converts them. The app does that in `src/features/gameplay/engineAdapter/teams.ts`.

**Units** are metric: metres, seconds, metres a second. On the field, `x` grows toward first base and `z` is negative toward center field. At the plate, the strike zone runs from -1 to 1 both ways.

### Saving

`saveGame(running)` gives plain data that can be written after every pitch, or in the middle of a play. The positions kept for the picture (`tracks`) are left out, because they are far bigger than the rest. Once the game is over, `snapshot` is `null` and the box score remains.

`openSaved` never throws. It returns `{ ok: true, running }`, or `{ ok: false, why }`:

| `why`        | Meaning                                         |
| ------------ | ----------------------------------------------- |
| `"newer"`    | Saved by a newer app, in a layout it can't read |
| `"finished"` | Nothing left to play                            |
| `"damaged"`  | Something the game needs is missing             |

- Raise `ENGINE_VERSION` with a release in which the same seed can play differently. A game saved by an older version still opens, goes on under the new one, and lists it in `continuedBy`.
- Raise `SAVE_FORMAT` when a saved field changes its meaning, and upgrade the older layout in `openSaved`.

Where the app stores these games is in the [persistence page](../../docs/rxdb-persistence.md#games-on-the-new-engine).

## How it is built

Each folder in `src/` may use only the ones below it:

| Folder                 | What it holds                                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `save`                 | Stores and reopens a game. ESLint doesn't check its place                                                            |
| `steps`                | What happens when: `advance`, questions, orders, one pitch, one play                                                 |
| `brains` and `referee` | What players and managers try, and what the rules say happened. Neither may use the other, and brains have no dice   |
| `physics`              | The flight of the ball, running, throwing, the swing, the umpire's eye                                               |
| `people`, `random`     | What ratings mean on the field; numbers looked up by seed and purpose. `people` rolls only for what a pitcher throws |
| `math`                 | Sines, roots, and logs that come out the same everywhere                                                             |
| `contract`             | The shared types. Start here: `game.ts`, `seats.ts`, `events.ts`                                                     |

`book` (the box score) uses only `contract`. `testing` is for tests and may use everything.

**Chance is looked up, not drawn in order.** `draw(seed, [pitchNo, "glove", "SS"])` always gives the same number. A new kind of draw therefore leaves every other number alone, and there is no random state to save.

## Tests

```bash
yarn workspace @blipit/engine test                      # tests and coverage limits
yarn workspace @blipit/engine typecheck
yarn workspace @blipit/engine run -T vitest run src/referee    # some of them, without coverage
ENGINE_GAMES=1000 yarn workspace @blipit/engine test    # many more whole games, for tuning
yarn packages:check                                     # every package; CI runs those a change affects
```

`@blipit/engine/testing` helps to test code that uses the engine:

- `testSetup(seed, options)` and `testTeam(...)` make teams, and `TEAM_KINDS` has the kinds the app has.
- `playGame(setup, script)` plays a whole game. The script can hold seats, answer questions, give orders, and save and reopen after every step.
- `problemsIn(game, book)` lists what doesn't add up in a finished game. It should be empty.

`majors.test.ts` compares whole seasons with the 2026 major leagues, from runs to pitch speeds, and `ENGINE_GAMES=1500` prints the table. The app has the same test for teams from its league generator. Run both in full before a change that can move a number is merged.

`rates.test.ts` compares many games with the major leagues, so a change to a number in `physics`, `people`, or `brains` can fail there. Measure with more games before moving a range.
