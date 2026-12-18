# Broadcast athlete pipeline and remaining visual quality gates

The player asset is a textured, skinned anatomical mesh derived from MakeHuman's CC0 core assets. It is not a collection of geometric actor stand-ins. This document records the authoring process and the limitations of the current motion and character fidelity. Refer to [the asset inventory](broadcast-assets.md) for ownership, licenses, and source URLs.

## Build the same source model

From the repository root, obtain the pinned upstream MakeHuman core data and extract the relevant components of the official CC0 system asset pack. The asset pack is approximately 268 MiB; the command below extracts only the directories used by our scripts rather than bundling the archive.

```bash
git clone https://github.com/makehumancommunity/makehuman.git /tmp/makehuman-core
git -C /tmp/makehuman-core checkout a8bc2d54ff0ac92e78ff71431b1023eda42bf482

curl --fail --location \
  https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip \
  --output /tmp/makehuman-system-assets.zip

unzip /tmp/makehuman-system-assets.zip \
  'clothes/male_casualsuit06/*' 'clothes/shoes06/*' 'hair/short01/*' \
  'skins/young_caucasian_male/*' 'skins/young_african_male/*' \
  'skins/young_asian_male/*' 'eyes/materials/brown_eye.png' \
  -d /tmp/makehuman-system-assets

blender -b -t 2 --python scripts/build-broadcast-player.py -- \
  /tmp/makehuman-core/makehuman/data /tmp/makehuman-system-assets \
  public/broadcast/players/v1/player.glb

python -m pip install Pillow
python scripts/prepare-broadcast-player-textures.py \
  /tmp/makehuman-system-assets public/broadcast/players/v1

yarn test src/features/gameplay/broadcast/characters
```

The generation was exercised with Blender 4.3.2 (bundled NumPy) and Pillow 13.0.0. The assets have no runtime Blender/Python dependency. Exported bytes may vary with tool versions. The source scripts author the skeletal mesh and convert the maps; all role-specific headwear, equipment, uniform numbering, and animation sequences are authored in TypeScript.

The current GLB contains five mesh sections, 42 joints, two named face morphs, and 31,338 triangles before the role-specific accessories. It is approximately 1.2 MB. The seven additional optimized texture maps bring the player package to approximately 1.8 MB. Geometry and maps are shared between players in a renderer; each player owns a separate skeleton and a bounded 512 × 512 canvas texture for names, numbers, team colors, and jersey details. Player appearances use the persistent ID hash, not game simulation RNG. The asset version is part of the worker cache URL; use a new version on incompatible changes.

## Present validation

- Character unit tests parse the actual committed GLB and instantiate articulated players from it using Three.js, rather than assuming a skin exists. Tests verify deterministic visual identities, finite pose samples, independent skeletal instances, shared mesh geometry, handedness, the two-hand bat animation and removal when running, failure when a texture or required part is missing, and disposal of loaded resources.
- A separate local Chromium WebGL visual smoke review rendered batter, pitcher, catcher, and umpire together. It showed faces, fingers, hair, skin colors, and textured team uniforms. Review iterations corrected spread batting arms using two-arm inverse kinematics and palm-oriented finger flexion based on the actual mesh's phalange joint offsets. The pitcher now brings the hands together during the set; catcher and umpire are in distinct crouches and a contoured mitt follows the actual glove hand. The source skin/hair textures are preserved with lighter hair tints and a shared, small procedural micro-normal texture for skin and fabric. Generated roster indexes no longer masquerade as surnames on jerseys. These smoke tests used software rendering and do **not** establish hardware performance.
- Skinned sections now frustum-cull using a fixed conservative 1.6 m model-local sphere centered at (0, 0.88, 0), rather than submitting every athlete or recomputing bounds from skinned vertices each frame. Tests sample real deformed vertices across all presented motion types and role-specific poses and verify that a distant offscreen player is excluded. This reduces submitted skinned geometry when players are outside the shot; it does not establish a frame-rate improvement on real hardware.

## Remaining production quality gates

The early character implementation is a functional broadcast visualization, but not yet broadcast-camera photorealism or AAA sports-game animation quality. Do not treat the following as completed simply because the scene renders:

| Area              | Existing capability                                                                                                                                                        | Required acceptance test before a production photorealism claim                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity          | Stable ID-selected skin, varied scale, two face morphs, four hair tints, custom name and number                                                                            | Compare the same roster member across 3D/Classic switches, saved-game restores, substitutions, and a second season. Validate recognizable different silhouettes, face structure, and hair styles in close-ups; one base mesh and haircut remain limited.                                                                                                                                                                             |
| Movement          | Author-created smooth key poses and two-bone batting grip; different pitch, swing, checked swing, run, walk, slide, dive, catch, call, tag, receive, and celebrate motions | Review complete sequences from front, side, and over-the-shoulder cameras. Verify that both feet plant in place rather than slide; verify running stride matches base progress, pitch release and bat contact synchronize to the ball, dives and slides have credible ground contact, and transitions do not snap. Current grounding uses the lowest transformed foot joint rather than terrain-aware leg IK or motion-capture data. |
| Equipment         | Curved cap/helmet, custom bat profile, leather-style glove, catcher cage and pads                                                                                          | Inspect the batter's two-hand grip at stance/contact/follow-through; validate hat/hair, fingers/handle, glove/hand, chest protector/arms, and catcher mask intersections frame by frame. The equipment remains a custom modeled approximation rather than scanned professional baseball gear; no collision-constrained equipment solution or dedicated batting-glove mesh is present.                                                |
| Character realism | Material-based skin and clothing with source photographic color detail                                                                                                     | Evaluate high-quality close-ups at native resolution. Flesh out normal/roughness variability, distinct hairstyles, anatomical body morphs, detailed seams, baseball-specific fabric and cleat models, facial detail, and lighting before describing the results as indistinguishable from real people.                                                                                                                               |
| Resource use      | Shared geometries/maps, independent skeletons and textures; cleanup covered in unit tests                                                                                  | Measure GPU and CPU frame timings, peak texture/buffer allocation and a stable memory plateau after repeated games and mode switches on real desktop and mobile GPUs. Existing model is uncompressed and has no separate character LOD; up to 14 active characters can exceed 400k skinned triangles before accessories. Confirm 60 FPS desktop / 30 FPS mobile goals on actual supported hardware, not SwiftShader.                 |

No motion-capture files are bundled. Authentic pitch styles, multiple player-specific motions, motion matching, realistic glove and bat contacts, facial animation, articulated helmet/gear fit, and GPU-validated LOD remain important follow-up work.
