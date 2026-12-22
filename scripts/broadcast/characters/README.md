# Character pipeline

Builds the players, coaches and umpires in `public/broadcast/characters/`. Faces, arms, hands and
uniform cloth are cut from Microsoft Rocketbox avatars (MIT; keep `LICENSE-rocketbox.txt` beside the
files). The skeleton and body shapes come from MakeHuman's CC0 base mesh. Hats, gloves, protective
gear and the bat are modeled by these scripts. No paid tool or proprietary runtime is involved.

## Rebuild

Use Python 3.13 on 64-bit Linux. Run from this folder.

```bash
python -m venv /tmp/characters
/tmp/characters/bin/pip install bpy==5.3.1 numpy==2.5.5 pillow==13.0.0 meshoptimizer==0.2.30a0 \
  scipy==1.18.1 scikit-image==0.26.0 fast-simplification==0.2.0 matplotlib==3.11.2
# The wheel is only read as data: nothing in it is installed or imported.
/tmp/characters/bin/pip download anny==0.6.2 --no-deps -d /tmp/anny
unzip -q /tmp/anny/anny-*.whl -d /tmp/anny/src

# The 23 avatars named in people.py, about 28 MB each. Read as data only.
mkdir -p /tmp/rocketbox
for a in $(/tmp/characters/bin/python -c "import people; print(*people.PLAYERS, *people.VETERANS)"); do
  curl -fsSL -o /tmp/rocketbox/$a.glb \
    https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb/resolve/main/engine/$a/$a.glb
done

P=/tmp/characters/bin/python; D=/tmp/anny/src/anny/data; W=/tmp/characters-work; mkdir -p $W
$P skeleton.py $D                                   # motion/skeletonRest.json; changes the pose contract
for g in jersey pants pants_high; do $P garments.py $D $W $g & done; wait   # cloth simulation
$P parts.py $D $W                                   # every piece at full detail
$P build.py $D $W                                   # gear textures and equipment-*.glb
$P people.py $D /tmp/rocketbox                      # people-*.glb, faces/, cloth, rig.json, people.json
yarn prettier --write ../../../src/features/broadcast/renderer/characters/*.json
```

Delete `$W/ao.npz` after moving a surface without changing its vertex count, so its shading is baked again.

## Stages

| File                                                    | Does                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `makehuman.py`                                          | Reads the base mesh, shape targets, rig and weights; checks the license is CC0 |
| `skeleton.py`, `athlete.py`, `rig.py`                   | Rest skeleton, reference body, 20 shapes, helper bones for joints and fingers  |
| `garments.py`                                           | Drapes the jersey and pants with Blender's cloth solver                        |
| `clothing.py`, `headgear.py`, `equipment.py`, `skin.py` | Every wearable piece, plus head, hands and hair                                |
| `unwrap.py`, `lod.py`                                   | Texture layout and the near, mid and far levels                                |
| `paint_kit.py`, `occlusion.py`                          | Normal and mask textures                                                       |
| `rocketbox.py`, `grip.py`                               | Fits an avatar to the skeleton; solves how each finger closes on a bat handle  |
| `helmet.py`                                             | Batting helmet, as a distance field                                            |
| `expressions.py`                                        | Which of the avatars' face shapes close-ups keep, for blinking, gaze and moods |
| `people.py`                                             | Jersey, pants, collar, arms, hands, cap, helmet and 23 faces                   |
| `glb.py`, `build.py`                                    | Quantized, meshopt-compressed GLB files                                        |

## Rules the assets follow

- The body under the uniform is never exported: only the head, neck, forearms, hands and undershirt ship.
- Team colors, skin tones and lettering are applied in the browser, never baked.
- Parts for one side are modeled on the left and reflected at run time.
