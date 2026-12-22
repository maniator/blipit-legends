# Banter

What Walt Brannigan and Josie Calder say to each other when nothing needs calling. It was written by five writers with
different strengths and then cut and corrected by a separate editor, using the repository's `bmad-party-mode` approach.
All of it is original to this project: the people, towns, teams and sayings are invented.

It is written in [ink](https://github.com/inkle/ink). The game reads the plain text itself, so no ink engine is sent to
players. `inkjs` is a development dependency that the tests use to play every exchange as real ink.

## Editing it in Inky

1. Open `banter.ink` in [Inky](https://github.com/inkle/inky). The five scripts it includes appear in the sidebar.
2. Edit an exchange, or add one like this:

   ```ink
   === booth_duck_catcher ===
   # topic:duck # slot:pitch # when:any # after:booth_duck_found
   JOSIE: About that duck in your book.
   WALT: Go on.
   JOSIE: It's a catcher.
   -> DONE
   ```

3. To hear it in Inky, put its name after the arrow in `banter.ink`.
4. Run `yarn test src/features/broadcast/booth`. It names any exchange that is too long, clashes, or has a typo.

| Tag                  | Meaning                                                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `topic:`             | One word. Two exchanges on one topic are kept apart.                                                                                                                         |
| `slot:`              | `pitch` is said between pitches, at most seven seconds. `break` is at most thirteen.                                                                                         |
| `when:`              | What has to be true, from the list in `parse.ts`. Rely on that and nothing else about today.                                                                                 |
| `after:`             | Optional. The exchange this one follows up. A story part airs a few pitches after the last one, other follow-ups a couple of innings later. Story names start with `story_`. |
| `not:`               | Optional. Exchanges, separated by commas, that must not air in the same game.                                                                                                |
| `engaged`, `excited` | After a line: how much feeling to put into it.                                                                                                                               |

`{batter}` and `{pitcher}` are the names of tonight's players, who are never given a pronoun.

Each line gets one voice recording, so ink's alternatives, conditions and choices are not used inside an exchange. To
say it differently another day, write a second exchange. The game does the choosing.

## How it is chosen

`director.ts` never airs an exchange twice in one game. It finishes a thread it has started, then prefers what this
listener has not heard, then what was heard longest ago, then what suits the moment. A hash of the game decides between
equals, so the same game with the same history sounds the same. `history.ts` keeps what was heard on the device.
When nothing suits, they stay quiet.
