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

## Pitch, swing and equipment

All positions are in metres. Home is the origin. Centre field is +Z, so first base is −X when viewed from behind the plate. A right-handed hitter stands at +X. The actor frame carries the rigid 0.837 m bat. The scaled skeleton reaches the grip using both shoulders, elbows, wrists and finger joints. The barrel axis at 0.68 m from the knob passes 0.069 m from the ball centre at contact, accounting for both radii. A miss and a checked swing have separate paths. Batters and runners use a shared batting-glove treatment painted on the hand areas of the skin texture. Catcher and plate umpire wear separate head-mounted cages.

The pitch model shares the release (0.16 of a play), plate contact (0.36), exchange (0.505), return release (0.655) and return catch (0.90) with the actors. A catch retracts and closes the mitt. The renderer reads the held ball from the animated palm or leather pocket after grounding and solving the two arms in joint space. Sampling a replay out of order uses the same poses and targets. Handedness, athlete identity and runners on base affect the delivery. The game supplies the pitch type and outcome. The path within the zone and spray direction are illustrations where the game does not record exact coordinates.

Motion is authored here. [Carnegie Mellon's motion capture collection](https://mocap.cs.cmu.edu/) permits incorporation into products with restrictions on resale of the data. The [collection FAQ](https://mocap.cs.cmu.edu/faqs.php) explains the limits on hand detail. [OpenBiomechanics](https://openbiomechanics.org/) publishes baseball research data under a noncommercial, share-alike license. Neither source contributes data to this build. A future clip import should preserve wrist sockets and retarget to the actual skeleton with a separate equipment pass.

## Fielding

The coverage model assigns a collector, a force receiver and a second receiver when the game records a double play. Those assignments share each pocket, transfer and release point with the flight model. A grounder takes a final short hop into a lowered mitt at 0.69. An infielder gathers and releases at 0.745. A relay reaches the turn at 0.82, leaves at 0.88 and reaches first at 0.97. Steal attempts reach the receiving glove at 0.85. The tag comes down at 0.945. A successful steal already has the leading cleat on the bag. A caught runner slides short of the bag. These fractions use the presentation clock, independent of the simulation.

The motion choice for a liner, deep fly or base hit illustrates its contact shape. The game supplies no tracking telemetry. Running phase follows distance covered. The slide aligns the leading foot to the runner path, while turns between bases still use straight segments. `fieldContact.test.ts` samples both handednesses, verifies the pocket and throwing-palm attachments, checks continuity through the relay, and measures cleat-to-bag and tag-to-cleat distances in the posed rig.

## Identity and motion

Home and road players use the same stable team shirt colour with ivory or road-grey trousers and team-colour piping on the outside leg seams. The current team schema has no custom uniform setting. The batting helmet covers the ear facing the pitcher. The plate umpire gives a one-arm signal for a strike and raises both hands for a foul. With runners on, the pitcher uses a shorter kick. The stride foot stays planted through release and follow-through. The runner takes a lead before the pitch, retreats on a take and returns to tag up on a caught fly. Multiple scorers cross home in order and move toward the dugout. On substitutions the departing player walks off in a separate lane.

## Cameras

Centre field and the batter close-up mirror across the diamond with batting side. Automatic coverage stays on the plate until the ball clears the barrel. Field cameras aim and adjust lens angle from ball distance. The base-running shot follows the moving player after a home run or hit pickup. Free view supports orbit, zoom and bounded ground-plane panning, including Shift with the arrow keys. Reduced motion uses a fixed wide view in automatic mode.

The base geometry is a 37 mm radius sphere. Below 2.4 projected pixels a colour-pass adjustment increases its diameter by at most a factor of four, leaving the world-space centre, shadow and close-up size unchanged. Very distant low-resolution views can still project below one pixel. Tests project both batter sides at 1280 × 720 and 360 × 560 and sample throws, fouls and drives in a portrait camera with short and long clips. Projection tests do not establish screen readability or sustained frame rate.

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

The rig tests in `pitchContact.test.ts` and `batting.test.ts` sample both sides of the plate, multiple athlete builds and the actual GLB. They check pitch release, exchange, return, wrist flexion, grip, swing and miss clearance, bunt contact and umpire elevation. These checkpoints leave full-speed visual review, terrain-aware feet, collision handling, player-specific motion, facial animation and GPU-validated LOD as separate quality gates.
