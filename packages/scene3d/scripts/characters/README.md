# Character pipeline

Builds the players, coaches and umpires in `packages/scene3d/public/broadcast/characters/`. Faces, arms
and hands are cut from Microsoft Rocketbox avatars (MIT; keep `LICENSE-rocketbox.txt` beside the
files). The jersey and pants are simulated by `garments.py`, over the torso of one of those avatars. The skeleton and body shapes come from MakeHuman's CC0 base mesh. Hats, protective
gear and the bat are modeled by these scripts; the glove and shoes come from two scans (CC BY 4.0). No paid tool or proprietary runtime is involved.

## Rebuild

Use Python 3.13 on 64-bit Linux. Run from this folder.

```bash
python -m venv /tmp/characters
/tmp/characters/bin/pip install bpy==5.3.1 numpy==2.5.5 xatlas==0.0.11 pillow==13.0.0 meshoptimizer==0.2.30a0 \
  scipy==1.18.1 scikit-image==0.26.0 fast-simplification==0.2.0 matplotlib==3.11.2
# The wheel is only read as data: nothing in it is installed or imported.
/tmp/characters/bin/pip download anny==0.6.2 --no-deps -d /tmp/anny
unzip -q /tmp/anny/anny-*.whl -d /tmp/anny/src

# The men in Microsoft's repository, about 2 GB. Read as data only.
git clone --depth 1 --filter=blob:none --no-checkout https://github.com/microsoft/Microsoft-Rocketbox /tmp/rocketbox
git -C /tmp/rocketbox ls-tree -r --name-only HEAD \
  | grep -E '^Assets/Avatars/.*Male_(Adult_)?[0-9]+/(Export/.*_facial.fbx|Textures/.*_(head|body)_(color|normal))' > /tmp/avatars.txt
git -C /tmp/rocketbox checkout HEAD --pathspec-from-file=/tmp/avatars.txt

# The glove and shoe scans, named by their Objaverse ids in scans.py. Read as data only.
# Look up each id in object-paths.json.gz of https://huggingface.co/datasets/allenai/objaverse
# and save the file it points to as /tmp/scans/<id>.glb.

P=/tmp/characters/bin/python; D=/tmp/anny/src/anny/data; W=/tmp/characters-work; mkdir -p $W
$P skeleton.py $D                                   # motion/skeletonRest.json; changes the pose contract
for g in jersey pants pants_high; do $P garments.py $D $W $g /tmp/rocketbox & done; wait   # cloth, a minute each
$P parts.py $D $W                                   # every piece at full detail
$P build.py $D $W /tmp/scans                        # gear and cloth textures, equipment-*.glb
$P people.py $D /tmp/rocketbox $W                   # people-*.glb, faces/, rig.json, people.json
yarn prettier --write ../../src/renderer/characters/*.json
```

The league's mark is separate: `node league-mark/build.mjs` draws the three SVG files beside it onto
`league-mark.webp`.

The cap's bill is broad and gently curved, with a nearly level profile rather than a steep downward fold.

A folder with a `.glb` file for each avatar works too, such as the copy at `codepawl/rocketbox-avatars-glb` on Hugging Face, which most of the shipped files were built from.

To add a face, put its avatar at the end of the players in `people.py` and of `PLAYER_FACES` in `packages/league/src/teams/faces.ts`, then run `people.py ... --new`. It builds only the faces that have no files yet and leaves the others as they are, and needs none of the other steps. Look at every side of it under a cap, a helmet and a mask first. Of the 72 men in Rocketbox, most of those not used are the same person as one who is, in other clothes, or have no ears or back of the head under what they wear.

`people.py ... --clothes` skips the faces, and then needs only `sports-male-04.glb`.
Delete `$W/ao.npz` after moving a surface without changing its vertex count, so its shading is baked again.

## Stages

| File                                                    | Does                                                                                                        |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `makehuman.py`                                          | Reads the base mesh, shape targets, rig and weights; checks the license is CC0                              |
| `skeleton.py`, `athlete.py`, `rig.py`                   | Rest skeleton, reference body, 20 shapes, helper bones for joints and fingers                               |
| `garments.py`                                           | Drapes the jersey and pants with Blender's cloth solver                                                     |
| `clothing.py`, `headgear.py`, `equipment.py`, `skin.py` | Every wearable piece, plus head, hands and hair                                                             |
| `unwrap.py`, `lod.py`                                   | Texture layout and the near, mid and far levels                                                             |
| `paint_kit.py`, `occlusion.py`                          | Normal and mask textures                                                                                    |
| `rocketbox.py`, `grip.py`                               | Fits an avatar to the skeleton; solves how each finger closes on a bat handle, hangs loose and makes a fist |
| `helmet.py`                                             | Batting helmet, as a distance field                                                                         |
| `mitt.py`                                               | Sculpts the catcher's mitt finely, and hands it on as if it were a scan                                     |
| `scans.py`                                              | Turns 3D scans of a real glove and shoe into light, unbranded models                                        |
| `wardrobe.py`                                           | Caps, and the collar and undershirt that show at the neck                                                   |
| `expressions.py`                                        | Which of the avatars' face shapes close-ups keep, for blinking, gaze and moods                              |
| `people.py`                                             | Collar, arms, hands, cap, helmet, faces, beards                                                             |
| `glb.py`, `build.py`                                    | Quantized, meshopt-compressed GLB files                                                                     |

## Rules the assets follow

- The body under the uniform is never exported: only the head, neck, forearms, hands and undershirt ship.
- Team colors, skin tones and lettering are applied in the browser, never baked.
- Parts for one side are modeled on the left and reflected at run time.
