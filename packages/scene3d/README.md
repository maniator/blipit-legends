# `@blipit/scene3d`

Everything that draws a ballgame in 3D: the player models, their skeleton and movements, the ballpark and its crowd, the cameras and the big screen. The app uses it for 3D Broadcast and for the players in the team editor, one at a time or two for the uniforms (`src/renderer/UniformScene.ts`).

It draws a `PlayScript`: who is where at which moment, what they do, and where the ball is. It doesn't know why. The app reads the game and writes the script, in `packages/broadcast/src/timeline/`. [How 3D Broadcast is built](../../docs/broadcast/architecture.md) covers the whole way from a pitch to a picture.

When someone breaks into a run with a foot in the air, that foot swings on until the run takes over instead of pausing there. Going into anything else, a foot that ends off the ground, like on a bag, gets there early.

The title screen uses [two stills from the broadcast](../../docs/identity.md#gameplay-photography). Visiting home does not start the renderer.

## What is in it

| Folder                    | What it is                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/field`               | The size and shape of the field, in metres                                                                        |
| `src/motion`              | The skeleton, every movement, recorded people in `recorded/`, and the solver that turns goals into joints         |
| `src/timeline`            | What a `PlayScript` is, and where everybody is at any moment of one (`sampling.ts`)                               |
| `src/renderer/characters` | Players, umpires and coaches: bodies, faces, uniforms and gear. A player's saved look comes from `@blipit/league` |
| `src/renderer/ballpark`   | Field, stands, crowd, sky, light and scoreboard                                                                   |
| `src/renderer/cameras`    | Television cameras. `seat/` is a fan's view and `eyes/` a player's                                                |
| `src/renderer/finish`     | What a camera does to a picture: blur, exposure, color                                                            |
| `src/renderer/scene`      | The ball, close-ups for the big screen, and getting everything ready                                              |
| `src/bigscreen`           | The shows and the joke commercials on the big screen                                                              |
| `public/broadcast`        | Models and pictures, served at `/broadcast/…`                                                                     |
| `scripts`                 | What the models, pictures and recorded movements are built with. `characters/` and `ballpark/*` have READMEs      |

The class that runs a whole game on screen, `BroadcastScene`, is in `packages/broadcast/src/renderer/scene/`, with the files that read names, numbers, rosters and tiredness from the game.

## What it must not do

ESLint checks the first two (`eslint.config.mjs`).

- **Import nothing from the app.** Only its own files, `three` and `@blipit/league`.
- **Never call `Math.random()`,** and never use the game's random numbers. `cosmeticFor(text)` in `src/timeline/cosmetic.ts` gives the same variety for the same text.
- **Never decide what happens,** or show a result before the script's `revealAt`.
- **Keep three.js out of `field`, `motion` and `timeline`,** so that they can be tested as plain functions.
- **Never be loaded by a Classic game.** Import `renderer/` with `import()` or for its types only. The build puts it in `assets/broadcast/`, which is downloaded when 3D or the team editor is first opened and kept for offline use.

## How to use it

Import a file by its path in `src`, or a folder that `exports` in `package.json` names:

```ts
import { REST_SKELETON, sampleMotion, solvePose } from "@blipit/scene3d/motion";

const pose = sampleMotion("bat_stance", 0, { side: "R", style: 0.5 });
const joints = solvePose(pose, REST_SKELETON);
```

`@blipit/scene3d/publicFiles` exports the Vite plugin that serves `public/` in development and
copies it into a build. Tests can import `publicFile()` from the same module to resolve a public
asset without depending on the current directory or repository layout.

### Logos on the grass

`createBallpark` takes a `drawFieldLogo` that returns the home team's logo as a square SVG. It is painted on the first-base side of home plate, and the game's own logo on the third-base side. Without it, or when it returns null or fails, the team's letters are painted instead. `src/field/logos.ts` has the places.

### Uniform previews

The team editor imports `UniformScene` from `@blipit/scene3d/renderer/UniformScene`. `UniformScene.create(canvas, baseUrl, signal, drawLogos, players?)` loads the character library and creates a scene. `scene.dress(team, players?)` keeps the existing picture until the requested players are ready, then draws one player or a pair of home/road uniforms. `scene.turn(angle)`, `frameOn(shot)`, `resize(width, height)` and `dispose()` control the picture and its lifetime. `frameOn` moves the camera to the face, the hands, the legs, the waist or the whole of a single player, stays after a resize or a change of clothes, and leaves a pair alone.

`UniformTeam` supplies colors, abbreviation and logo metadata. `UniformPlayer` supplies a stable id, last name, number, saved look, held item (`glove`, `mitt` or `bat`) and side. `SAMPLE_PLAYERS` is the default pair for a team without roster players yet. The app shows a flat uniform drawing if WebGL or the 3D assets are unavailable.

Height, build and softness determine a player's appearance in the preview and broadcast. A stored
weight does not change the visual shape.

Selected facial hair is layered over every face, including those photographed with facial hair.
The photo's own facial hair cannot be shaved away by these settings.

## Where the models come from

Every model, picture and recorded movement is listed with its source and license in [assets.md](../../docs/broadcast/assets.md) and on the game's Credits page. License files are beside what they cover: `public/broadcast/characters/LICENSE-rocketbox.txt`, `public/broadcast/ballpark/LICENSE.txt` and `src/motion/recorded/LICENSES.md`. Record a new one there before you commit it.

### Fan clothing

The crowd mixes everyday clothes with replica jerseys, logo tees and pullovers. Fans of either team can wear both clubs’ original primary and accent colors plus white and gray. A single canvas texture holds the chest prints, logos and roster backs, with the two clubs in adjacent tiles. Missing artwork falls back to initials.

## Tests

```bash
cd packages/scene3d
yarn typecheck
yarn test
```

Tests that need whole games are in the broadcast package, because the engine is there too: `packages/broadcast/src/regressions/` and beside the timeline. Run both after a change. They also cover much of the drawing code, so coverage here is lower than what is really tested. `scripts/broadcast/booth/shoot.mjs` draws pictures before and after a change.
