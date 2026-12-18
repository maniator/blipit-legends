# Comparing spectator renderers

Run the diagnostic from the project root with Node 24, installed project dependencies, Chrome, a hardware WebGL 2 device and tar. It prints the fresh evidence directory. Pass `--out <new-directory>` to select another location.

```sh
node scripts/compare-broadcast-crowd.mjs --buildOnly --ez
node scripts/compare-broadcast-crowd.mjs
node scripts/compare-broadcast-crowd.mjs --ez --measure
node scripts/compare-broadcast-crowd.mjs --ez --measure --compact
```

The default checks the current native culler against the same production scene with per-seat culling disabled. It records nine PNGs per method and an untimed `report.json` containing device, resolution, Three revision, textures, draw calls, triangles and mean array-buffer subdata bytes per pregame zoom frame. Compare matching filenames visually, especially raised arms and signs. The high setting renders at 786 × 491. Compact uses Medium at 465 × 375 on the same computer.

`--ez` adds linear and BVH culling with [Three.ez InstancedMesh2 0.3.16](https://github.com/agargaro/instanced-mesh/blob/78f5a94e63ad45aa32fadce82490c275cb617fff/LICENSE) and [bvh.js 0.0.13](https://github.com/agargaro/bvh.js/blob/92bff80eecc56cb6f61ae3d23af2ddc7f0d5eee5/LICENSE). Both are MIT licensed. The script checks pinned SHA-512 digests before extracting npm archives inside the output directory. It retains their license notices and runs no installation scripts. The game dependency tree stays unchanged. Three.ez alters shared shaders on import, so each path has an isolated bundle and page. The adapter preserves matrices, colors, shader motion, palette addresses, detailed and distant geometry and LOD swaps. The comparison uses fixed attendance. `--buildOnly` checks bundling without opening Chrome.

For timing, close competing GPU workloads and use `--measure`. Four counterbalanced rounds cover seated, standing, pitching, wide, overhead, panning and pregame zoom views. Each view has 12 warmed batches of eight frames, ending in a synchronous one-pixel readback. Each `batches` entry is elapsed milliseconds per frame. For each view, compare the median batch of each method to the baseline from the same round. Report the median of those four percentage changes. The diagnostic isolates the stadium with the current checkout's camera, art and shaders. Full-game frame rates, physical phones, thermal behavior and canonical Docker checks require separate tests.

## Measurements on a desktop RTX 3060

A repeat of the four paths at [cb3d62d5](https://github.com/maniator/blipit-legends/commit/cb3d62d5) used Chrome 158.0.8127.108, ANGLE D3D11, Three revision 184, a 786 × 491 High field and the untimed diagnostic above.

| Method          | Pitching draw calls | Pitching triangles | Textures | Mean pregame zoom buffer writes per frame |
| --------------- | ------------------: | -----------------: | -------: | ----------------------------------------: |
| Baseline        |                 191 |          3,452,249 |       26 |                                  51 bytes |
| Native          |                 122 |            621,074 |       26 |                              17,784 bytes |
| Three.ez linear |                 122 |            621,074 |      378 |                             182,122 bytes |
| Three.ez BVH    |                 121 |            574,690 |      378 |                             183,839 bytes |

Before the adaptive zoom change, four counterbalanced rounds in the original diagnostic measured native median batch time reductions of 23.6% seated, 25.1% standing, 35.3% pitching, 36.8% wide and 23.8% panning. Compact results were 16.9%, 16.7%, 15.3%, 21.6% and 12.6% on the same GPU. The linear adapter was slower in every view. BVH only improved the desktop pitching view and used about 24.55 MiB more live JavaScript heap. The game retains the native path.

The initial native method increased pregame zoom times by 19.3% at High and 29.4% at Medium. Reusing a conservative set during a narrowing zoom reduced mean instance uploads from 681.66 to 17.37 KiB per frame at High and from 382.31 to 12.97 KiB at Medium. All 36 matched pictures were identical. This correction added 1.13% and 0.96% more submitted triangles respectively. A fresh timed zoom comparison, a headed run and physical mobile measurements are still needed.
