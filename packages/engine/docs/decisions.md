# Who decides

> Part of [`@blipit/engine`](../README.md). The types are in `src/contract/seats.ts`.

## Seats

Each team has one seat for the manager and one for every player. A person takes a seat with the `takeSeat` order and gives it back with `leaveSeat`, at any moment. **The computer holds every other seat**, so a game without people plays by itself.

Taking a manager's seat brings the manager's questions. Taking a player's seat brings the question of which pitch to throw or whether to swing, and lets a person steer that player with `field` and `run` orders while the ball is live. The app's Manager Mode uses only the manager's seat.

## Questions

When a person's decision is needed, `advance` stops early and `game.open` holds the question.

```ts
import { advance, createGame } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";

const start = createGame(testSetup(7));
const seat = { side: 1, role: "manager" } as const;

let { game } = advance(start, { orders: [{ do: "takeSeat", seat }], until: "final" });

while (game.open) {
  const { id, kind } = game.open;
  const answer =
    kind === "steal"
      ? ({ question: id, by: "person", value: "go" } as const)
      : ({ question: id, by: "skip" } as const);
  ({ game } = advance(game, { answer, until: "final" }));
}
```

| Question          | Who     | When                                                                                                         |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `intentionalWalk` | manager | From the seventh, score within two, one or two out, first base open, a runner on second or third             |
| `steal`           | manager | A runner on first, or on second with under two out, the next base open, and the chance is at least `stealAt` |
| `pinchHitter`     | manager | From the seventh, under two out, a runner on second or third, count 0-0                                      |
| `bunt`            | manager | From the sixth, score within two, count at most 1-1, a runner on first or second (with one out, on second)   |
| `count30`         | manager | The count is 3-0                                                                                             |
| `count02`         | manager | The count is 0-2                                                                                             |
| `pitch`           | player  | A person holds the pitcher's seat. `kinds` lists what the pitcher throws, and another kind is refused        |
| `swing`           | player  | A person holds the batter's seat                                                                             |

The exact conditions are the `wants…Asked` functions in `src/brains/manager.ts` and `PROMPTS` in `src/steps/decide.ts`. A person who manages the team at bat gets at most one of the batting questions for each batter, whatever the table says.

**No answer never means the computer's choice.** `skip` and `timeout` both use the question's `ifSilent`, which is to do nothing special: hold the runner, pitch to the batter, throw the pitcher's first pitch down the middle.

An answer to a question that is no longer open is refused with a `refused` event. A `decided` event records each answer to a question, who gave it, and the chance that was shown. For the computer's manager it comes only when that manager does something other than `ifSilent`.

## Orders

Orders need no question. When they work depends on the order:

- **At once:** `takeSeat` and `leaveSeat`. Also `field` and `run`, which need that player's seat and a live ball.
- **At the next moment between two pitches:** `substitute`, `changePitcher`, `strategy`, and `settings`. `strategy` needs the manager's seat, because the computer picks its own. A pitching change waits for the next half inning if someone has batted or run for the pitcher.

An order that isn't possible comes back as a `refused` event with a reason, and the game goes on.

## The computer's manager

`src/brains/manager.ts` goes by rules and rolls no dice. The same situation always gets the same decision, so a surprising choice can be explained from the code. `ManagerSettings` is what makes one manager differ from another.

It decides steals, bunts, intentional walks, pinch hitters, the strategy, and when the pitcher comes out and who replaces them. The simplest answers are in `PROMPTS` itself: it takes at 3-0 and protects the plate at 0-2. Players' own choices of pitch and swing do use the seeded dice.

### How often it does each thing

Counted in all 2,429 games of the 2026 season ([Retrosheet](https://www.retrosheet.org/)), against 1,200 to 1,600 games between league teams. Change a rule in `manager.ts` and count again.

| Each team, per game               | Majors          | Before        | Now             |
| --------------------------------- | --------------- | ------------- | --------------- |
| Steals tried                      | 0.88            | 0.74          | 0.74            |
| The same with 0, 1 and 2 outs     | .18 / .33 / .37 | .06 / .68 / 0 | .15 / .34 / .25 |
| Steals that work                  | 77%             | 79%           | 76%             |
| Sacrifice bunts                   | 0.14            | 0.06          | 0.15            |
| Intentional walks                 | 0.11            | 0.04          | 0.11            |
| Pinch hitters                     | 0.79            | 0.18          | 0.77            |
| Pitches by the starter            | 88              | 89            | 89              |
| Starters with 110 pitches or more | 0.5%            | 3.3%          | 0.5%            |
| Pitchers used                     | 4.3             | 3.8           | 3.8             |

The numbers a person can set start from the same season. `stealAt` is 0.75, because stealing second pays off from a 68% to 77% chance, by outs. `computerStealAt` is only the least the computer accepts. It asks for more with nobody out, two or three behind, or with a runner who isn't one of the two quickest in the lineup, it never runs with a good bat up, and it never goes for third with two out.

### No defensive shift

The majors forbade it in 2023, and Naftali had it taken out of the game in December 2026. `openSaved` drops it from older saves: whether it was on, its switch, and a question about it that was still open.

## What a strategy is worth

Averages per game for a team that keeps one strategy all game against one that stays on Balanced, 1,500 games each, with stealing, bunts and pinch hitters off:

| Strategy   | Walks | Strikeouts | Hits | Home runs | Runs | On the bases                       |
| ---------- | ----- | ---------- | ---- | --------- | ---- | ---------------------------------- |
| Balanced   | 3.7   | 8.3        | 8.4  | 1.17      | 4.5  |                                    |
| Aggressive | 2.2   | 7.6        | 9.0  | 1.46      | 4.6  | Bigger leads, dares more           |
| Patient    | 5.6   | 9.8        | 7.7  | 1.11      | 4.9  | Smaller leads, dares less          |
| Contact    | 3.2   | 7.1        | 9.0  | 1.23      | 4.7  | Slightly bigger leads, dares more  |
| Power      | 3.7   | 9.3        | 8.2  | 1.35      | 4.6  | Slightly smaller leads, dares less |

The app tells players in a line each what holds both here and in the engine it still uses: `src/features/gameplay/components/StrategyPicker/strategies.ts` and the help page on Manager Mode. When `STYLE`, `TEMPER` or `RUNNING` changes, measure again and check those words.

## Adding a question

1. Add a line to `AskMap` in `src/contract/seats.ts`: what the seat is told, and the shape of its answer.
2. For a manager's question, add it to `PROMPTS` and `ORDER` in `src/steps/decide.ts`. TypeScript asks for every part of `PROMPTS`. It doesn't notice a question missing from `ORDER`, and then nobody is ever asked.
3. The app needs a prompt for it as well: see `src/features/gameplay/engineAdapter/`.
