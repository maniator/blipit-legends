# Moving the 3D code into `packages/scene3d`

The 3D drawing code moved out of the app into [`packages/scene3d`](../../../packages/scene3d/README.md). `run.mjs` made the move. It is a commit of its own with nothing changed by hand, so a branch from before the move can repeat it on its own files and then has nothing left to combine.

## Bring an older branch across

Commit your work, then run this in the repository:

```bash
git fetch origin master
git show origin/master:scripts/broadcast/move/bring.mjs > /tmp/bring.mjs
node /tmp/bring.mjs
yarn install
```

It merges master as it was just before the move, moves your branch's files, and then merges the rest of master. If it stops for a conflict, solve it, run `yarn install`, commit, and run it again. It commits the move without the commit hook, which would run nearly every test. So when it is done, run `yarn typecheck`, `yarn packages:check` and your tests, and push as usual. It never rewrites your commits, so no force-push is needed.

If it says that a file "would move, but needs … from the app", your branch made drawing code read the app. Hand that in as a parameter instead, or put the file in a folder that stays, such as `timeline/`.

## Where things are now

| Before                                                            | Now                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| `packages/broadcast/src/{field,motion,bigscreen,renderer}`        | the same folders in `packages/scene3d/src`, apart from the next row |
| `renderer/stadium.ts` and seven files of `renderer/scene`         | still there: they read the state of a game                          |
| `timeline/{types,sampling,contact,ballistics,poseBlend,cosmetic}` | `packages/scene3d/src/timeline`; the rest stays                     |
| `public/broadcast/{characters,ballpark}`                          | `packages/scene3d/public/broadcast`, at the same web address        |
| `scripts/broadcast/{characters,motion/recorded}`                  | `packages/scene3d/scripts`                                          |
| `scripts/broadcast/ballpark/{fans,photos,skies}`                  | `packages/scene3d/scripts/ballpark`                                 |

Tests moved with their files, unless they play games. Those are where they were.

Delete this folder once no open branch is older than the move.
