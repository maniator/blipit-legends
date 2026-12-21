# Banter

What Walt Brannigan and Josie Calder say to each other when nothing needs calling. It was written by five writers with
different strengths and then cut and corrected by a separate editor, using the repository's `bmad-party-mode` approach.
All of it is original to this project: the people, towns, teams and sayings are invented.

## Reading and adding to it

One exchange per line:

    id [topic] slot moment after:earlier-id not:clashing-id | W: Line. / J!: Louder. / W!!: Loudest.

- **slot**: `pitch` lasts at most seven seconds, `break` at most thirteen.
- **moment**: what has to be true, from `parse.ts`. The line may rely on that and on nothing else about tonight's game.
- **after**: picks up an earlier exchange. Stories continue a few pitches later, callbacks a couple of innings later.
- **not**: exchanges that would contradict or echo this one in the same game.
- `{batter}` and `{pitcher}` are names. Nobody in tonight's game is given a pronoun.

## How it is chosen

`director.ts` never airs an exchange twice in one game. It finishes a thread it has started, then prefers what this
listener has not heard, then what was heard longest ago, then what suits the moment. A hash of the game decides between
equals, so the same game with the same history sounds the same. `history.ts` keeps what was heard on the device.
When nothing suits, they stay quiet.
