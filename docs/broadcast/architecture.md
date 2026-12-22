# 3D Broadcast — Architecture

An immersive, television-style way to watch a Ballgame. The existing simulator decides everything; the broadcast only illustrates what it decided.

**Status: beta.** It is on `master` and opt-in; Classic stays the default. It shows games of today's engine (`src/features/gameplay/context/`). With the [hidden test switch](../architecture.md#the-new-engine-behind-a-hidden-switch) on, exhibition games come from the replacement engine in `packages/engine`, through the same play events. [Architecture Reference](../architecture.md#3d-broadcast-beta) covers how it plugs into the app.

## One direction of flow

```
GameAction → reducer → State ──────────────► saves, stats, Manager Mode (authoritative, immediate)
                  └──► PlayEvent ─► PlayScript ─► BroadcastDirector clock
                                                   ├─ renderer (actors, ball, cameras)
                                                   ├─ booth and stadium audio
                                                   └─ presented State (scorebug, log, stats)
```

1. **`PlayEvent`** (`src/features/gameplay/context/playEvents.ts`) — typed facts derived purely from `(before, action, after)`. No play-by-play text is read, no PRNG is consumed, and nothing is added to `State`, so saves and seeds are untouched.
2. **`PlayScript`** (`src/features/broadcast/timeline/`) — a pure function of one event. It holds every actor's path and motions, the ball's flight, camera shots, sound cues and the moment the result may be revealed. It is built once and then only sampled, so pause, seek, skip and replay cannot drift.
3. **Director** (`src/features/broadcast/director/`) — owns a queue of scripts and one clock. Autoplay asks it whether the last play has finished before throwing the next pitch.
4. **Presented state** — the scoreboard, log and stats read `event.before` until the script's reveal time and `event.after` from then on. Saves and manager decisions always use the authoritative state.

## Module map

| Path                                   | Role                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/features/broadcast/field`         | Regulation geometry in metres; no rendering                                                                |
| `src/features/broadcast/timeline`      | Play scripts and pacing                                                                                    |
| `src/features/broadcast/director`      | The clock and queue of plays, and which plays get a replay                                                 |
| `src/features/broadcast/closePitch`    | Which pitches the announcers find close, and their replay with the strike zone                             |
| `src/features/broadcast/motion`        | Goal-space poses, motions and the inverse-kinematics solver                                                |
| `src/features/broadcast/renderer`      | three.js scene; lazy-loaded, never fetched by Classic games. The team editor's uniform preview uses it too |
| `src/features/broadcast/renderer/seat` | Watching from the stands: seats, where a fan looks, live picture for the big screen                        |
| `src/features/broadcast/renderer/eyes` | Watching as a player or umpire: whose eyes, where they look, how the view follows                          |
| `src/features/broadcast/bigscreen`     | Shows for the big screen, drawn as pure functions of time                                                  |
| `src/features/broadcast/audio`         | Mixer, crowd, effects, organ; 3D only so far                                                               |
| `src/features/broadcast/booth`         | Two-person commentary writing, recorded lines and speech engines                                           |
| `src/features/broadcast/voices`        | The optional studio voice download, and changing voices mid-game                                           |
| `src/features/broadcast/components`    | Scorebug, broadcast graphics, Manager Mode dock, view switcher, settings                                   |
| `src/features/broadcast/hooks`         | Tie the scene, sound and automatic replays to React                                                        |
| `src/features/broadcast/floating`      | Picture-in-Picture                                                                                         |
| `src/features/broadcast/offline`       | Downloading 3D and keeping it on the device                                                                |
| `src/features/broadcast/analytics`     | Usage reports; see [analytics.md](analytics.md)                                                            |
| `src/features/broadcast/regressions`   | One test per reported bug; see [regressions.md](regressions.md)                                            |

`field`, `timeline` and `motion` must stay free of three.js and React so they can be tested as plain functions.

## Decisions

### Renderer: three.js on WebGL 2

| Option            | Verdict                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| three.js          | **Chosen.** Mature skinning, instancing and PBR; tree-shakes into one lazy chunk; WebGL 2 reaches all targets |
| React Three Fiber | Adds a second reconciler for a scene that is driven by one sampled clock, not by React state                  |
| Babylon.js        | Comparable fidelity, larger baseline download                                                                 |
| WebGPU only       | Would exclude current users; can be revisited behind the same renderer boundary                               |

### Characters: MakeHuman base mesh through a scripted pipeline

The faces, hands and cloth players wear now come from Microsoft Rocketbox avatars (MIT), fitted to this skeleton. The original decision was:

MakeHuman's base mesh, body targets, game rig and weights are CC0 and scriptable, so every asset can be regenerated from pinned inputs. Uniforms and equipment are original geometry. See [assets.md](assets.md).

### Motion: goal-space poses with inverse kinematics

Hands, feet and the ball have to meet at exact places and times that vary with every play. Motions therefore describe goals (pelvis, chest, wrists, ankles) and a solver produces joint rotations. A planted foot is a fixed world point, so it cannot skate, and a catch is a constraint, so the glove is where the ball is. Recorded motion can later supply the goals without changing the contract.
