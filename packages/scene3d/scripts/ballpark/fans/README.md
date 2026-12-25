# Spectator pipeline

`build.py` turns seventeen photographed people from Microsoft Rocketbox into three files in `packages/scene3d/public/broadcast/ballpark/`:

- `crowd.bin` (gzip inside, read by `crowd/unpack.ts`): every body at four levels of detail, how each face moves when the mouth opens or rounds, and one matrix texture holding every key pose for every body.
- `faces.webp`: one square per person with their body, face and loose hair.
- `cloth.webp`: which parts of those squares are a shirt that may change colour, and how solid each strand of hair is.

`neighbours.bin`, `neighbours-faces.webp` and `neighbours-cloth.webp` hold seventeen more people in the same form, at the nearest level of detail only. They sit near a viewer in the stands, so that no face is seen twice there, and are downloaded when somebody takes a seat. See `crowd/neighbours.ts`.

The command and pinned versions are at the top of `build.py`. The source files are not in the repository.

| File           | Role                                                                               |
| -------------- | ---------------------------------------------------------------------------------- |
| `cast.py`      | Who sits in the stands. `BODIES` in `crowd/people.ts` lists them in the same order |
| `rocketbox.py` | Reads a GLB file and maps its bones and face shapes onto the crowd's               |
| `pictures.py`  | Packs the photographs, paints out badges and finds the shirt                       |
| `headwear.py`  | Caps, sunglasses and hand props, made here                                         |
| `skeleton.py`  | Skeleton of twenty-six bones, fingers included, and the inverse-kinematics solver  |
| `poses.py`     | Key poses as goals, solved separately for each body                                |

Shirt colour, pattern, lettering, caps and accessories are chosen in the browser, so they cost no download. So are builds: the photographed people are nearly all slim, and `crowd/builds.ts` works out, when the file is read, how each point moves on somebody slimmer or heavier. It finds joints by the bone numbers in `skeleton.py`, so change both together. Backs never move, because that is where the chair is, and hands, eyes and caps stay as they are. `joined.test.ts` checks that seams stay shut, that clapping hands meet and that people in the aisles stand on the steps. `seated.test.ts` measures every person in every pose against the chairs, the row in front and the railing. `clearance.test.ts` checks that nobody reaches a viewer, in any seat. All three measure the slimmest and the heaviest; `builds.test.ts` checks who gets which build.

## Licence

The people are from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), read as GLB files from `codepawl/rocketbox-avatars-glb` on Hugging Face. They are under the MIT licence, whose notice ships in `packages/scene3d/public/broadcast/ballpark/LICENSE.txt` and must stay with the files.
