# 3D Broadcast — Coordination

How the parallel workstreams fit together. The lead thread owns this file, the integration branch, the draft pull request and [requirements.md](requirements.md).

## Rules

- Start from the integration branch `claude/project-thread-kgi8r7`. Open a **draft** pull request against that branch, not `master`. Never force-push it.
- Change only the paths you own. If you need something elsewhere, ask the lead.
- `*/types.ts` under `packages/broadcast/src` and `field/geometry.ts` are shared contracts. Only the lead changes them, and affected workstreams are told before a breaking change is pushed.
- Do not open, read or refer to pull request #272 or its branch.
- Never use the game PRNG (`@shared/utils/rng`) or `Math.random()`. Derive variety from `fnv1a` in `@storage/hash` (`@blipit/league` in the package).
- Never read play-by-play text to learn what happened. Use `PlayEvent`.
- Record every asset in [assets.md](assets.md) before committing it: source, author, license, changes. Generated assets need their generator in the repository.
- Follow `CLAUDE.md` and `docs/style-guide.md`. Aim for files under 200 lines. Tests live beside the code.
- Dependencies: ask the lead before adding one, so the lockfile has a single writer.
- Look at what you made. Render or listen, fix what is wrong, and repeat. Passing tests do not show that something looks or sounds right.
- Say plainly what was measured, what was software-rendered or emulated, and what was not tested.

## Ownership

| Workstream | Owns                                                                                                                                   | Implements                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Lead       | `src/features/gameplay/**`, `field/`, `timeline/`, `hooks/`, `renderer/scene/`, `renderer/cameras/`, all `types.ts`, `docs/broadcast/` | `PlayScript`, director, cameras, wiring      |
| Characters | `packages/scene3d/scripts/characters/`, `packages/scene3d/public/broadcast/characters/`, `renderer/characters/`                        | `LoadCharacterLibrary`                       |
| Motion     | `motion/` except `types.ts`, `scripts/broadcast/motion/`, `packages/scene3d/scripts/motion/`                                           | `SampleMotion`, `GetMotionInfo`, `SolvePose` |
| Ballpark   | `packages/scene3d/scripts/ballpark/`, `packages/scene3d/public/broadcast/ballpark/`, `renderer/ballpark/`                              | `CreateBallpark`                             |
| Audio      | `audio/`, `scripts/broadcast/audio/`, `public/broadcast/audio/`                                                                        | `CreateStadiumAudio`                         |
| Booth      | `booth/`, `scripts/broadcast/voices/`                                                                                                  | `CommentaryWriter`, `VoiceEngine`            |
| Overlay    | `components/`                                                                                                                          | Scorebug, graphics, Manager Mode dock        |

Paths without a leading folder are relative to `packages/broadcast/src` or, for `field/`, `motion/`, `bigscreen/` and most of `renderer/`, to `packages/scene3d/src`.

## Public entry points

The lead imports exactly these:

- `renderer/characters/index.ts` → `loadCharacterLibrary`
- `renderer/ballpark/index.ts` → `createBallpark`
- `motion/index.ts` → `sampleMotion`, `getMotionInfo`, `solvePose`, `REST_SKELETON`
- `audio/index.ts` → `createStadiumAudio`
- `booth/index.ts` → `createCommentaryWriter`, `createVoiceEngine`
- `components/index.ts` → `BroadcastOverlay`

## Handing off

Tell the lead: the pull request, what changed, exact test commands and results, requirement IDs met with evidence, and known gaps. The lead reviews and merges. An item becomes Verified only after someone other than its author has checked it.
