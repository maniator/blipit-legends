# Spectator pipeline

`build.py` turns seventeen photographed people from Microsoft Rocketbox into three files in `public/broadcast/ballpark/`:

- `crowd.bin` (gzip inside, read by `crowd/unpack.ts`): every body at four levels of detail, how each face moves when the mouth opens or rounds, and one matrix texture holding every key pose for every body.
- `faces.webp`: one square per person with their body, face and loose hair.
- `cloth.webp`: which parts of those squares are a shirt that may change colour, and how solid each strand of hair is.

The command and pinned versions are at the top of `build.py`. The source files are not in the repository.

| File           | Role                                                                               |
| -------------- | ---------------------------------------------------------------------------------- |
| `cast.py`      | Who sits in the stands. `BODIES` in `crowd/people.ts` lists them in the same order |
| `rocketbox.py` | Reads a GLB file and maps its bones and face shapes onto the crowd's               |
| `pictures.py`  | Packs the photographs, paints out badges and finds the shirt                       |
| `headwear.py`  | Caps, sunglasses and hand props, made here                                         |
| `skeleton.py`  | Twenty-bone skeleton and the inverse-kinematics solver                             |
| `poses.py`     | Key poses as goals, solved separately for each body                                |

Shirt colour, pattern, lettering, caps and accessories are chosen in the browser, so they cost no download. `joined.test.ts` checks that seams stay shut, that clapping hands meet and that people in the aisles stand on the steps.

## Licence

The people are from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), read as GLB files from `codepawl/rocketbox-avatars-glb` on Hugging Face. They are under the MIT licence, whose notice ships in `public/broadcast/ballpark/LICENSE.txt` and must stay with the files.
