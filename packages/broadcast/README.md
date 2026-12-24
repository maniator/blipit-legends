# `@blipit/broadcast`

The broadcast layer for BlipIt Legends: timeline scripts, director, announcers, stadium audio, UI overlays, and regression coverage for presenting a simulated game in 3D.

This package now owns the former `src/features/broadcast` code. App routes and gameplay state still live in `src/`; this package reads authoritative game events and renders/presents them.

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
preview is ready; changing the held item returns to the wider view. Both controls sit outside the
picture so they do not obscure the face. The drawing and retry control remain the fallback when 3D
cannot load.

## Validation

```bash
cd packages/broadcast
yarn typecheck
yarn test
```
