# `@blipit/broadcast`

The broadcast layer for BlipIt Legends: timeline scripts, director, announcers, stadium audio, UI overlays, and regression coverage for presenting a simulated game in 3D.

The booth reads the same Ink dialogue on Windows and Unix. The parser accepts CRLF and LF before it strips comments, so a checkout can use either line ending.

App routes and gameplay state still live in `src/`; this package reads authoritative game events and renders/presents them.

Fielders use their recorded throwing hand for their glove and movements, independently of their batting side. Without one, they throw from their batting side; switch hitters default to right.

## What is in it

| Folder            | Purpose                                           |
| ----------------- | ------------------------------------------------- |
| `src/timeline`    | Build and sample play scripts from game events    |
| `src/director`    | Clock/queue orchestration and replay decisions    |
| `src/booth`       | Announcer writing, recorded lines, speech engines |
| `src/audio`       | Crowd, effects, organ, mixer                      |
| `src/components`  | Broadcast UI components and settings UI           |
| `src/hooks`       | React hooks binding scene/audio/director          |
| `src/regressions` | End-to-end broadcast behavior regression tests    |

## Rules

- Never decide gameplay outcomes; only present what the engine already decided.
- Keep deterministic behavior across pause/seek/replay.
- Keep imports explicit and bounded; no hidden randomness.

The uniform preview offers a face-zoom toggle when enabled for a single-player editor. Its turn
controls remain available in either view. An optional equipment action appears only when the 3D
preview is ready; changing the held item preserves the chosen zoom. Both controls sit outside the
picture so they do not obscure the face. The drawing and retry control remain the fallback when 3D
cannot load.

## Outs called as they are made

The booth has its say at the `result` cue, when the last umpire has made his call. Some plays are
told in parts instead, each as it happens:

- `caught`: a fly ball is caught and a runner is still on his way. The runner follows at `result`.
- `first_out`, then `second_out`: a ground ball with fewer than two outs. Each cue comes as the ball
  reaches the glove, and the rest follows at `result`.

The first out sounds the same whether or not a second follows. `first_out` is cued on both
(`timeline/outCalls.ts`), its words are chosen without looking at the outcome
(`booth/writer/outs.ts`), and the time that the contact call gets leaves these cues out. Keep it that
way, or the call gives the play away. First outs have to be short: the second is about 1.4 seconds
later. When it comes sooner than 1.2 seconds, one call at `second_out` tells of both. At the fastest
speed everything is told at `result`.

A line in `booth/writer/phrases/outs.ts` that has no recording is never picked while the recorded
announcers are on. Once its clip is in the manifest it is used without another change.

Fans can wear replicas of any player's jersey. When the park opens, `Shirts.fanShirts` supplies each roster's surnames and numbers using the same assignments as the players on the field. A road uniform change leaves fan merchandise in the original club colors.

## Validation

```bash
cd packages/broadcast
yarn typecheck
yarn test
```
