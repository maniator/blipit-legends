# 3D Broadcast — Asset Provenance

Every shipped asset must be listed here before it is merged. Only licenses compatible with redistribution in this GPL-3.0 repository are accepted.

| Asset                                            | Source                                                                                                                                                                                            | Author                            | License                       | Modifications                                                                                                                         | Shipped as                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Crowd, umpire and PA clips                       | Spoken by [Kokoro-82M](https://www.npmjs.com/package/kokoro-q8-shards) with stock voices from [kokoro-js](https://www.npmjs.com/package/kokoro-js) 1.2.1; scripted lines written for this project | Model: hexgrad; mix: this project | Apache-2.0 (model and voices) | Hundreds of voices varied, layered with synthesized applause and noise, placed in a synthesized stadium by `scripts/broadcast/audio/` | `public/broadcast/audio/*.mp3` |
| Ballpark organ, bat, glove, wall and dirt sounds | Synthesized at run time in `src/features/broadcast/audio/`                                                                                                                                        | This project                      | GPL-3.0 (project)             | No samples                                                                                                                            | Code                           |
| Organ melodies                                   | Original, or public-domain compositions credited per tune in `src/features/broadcast/audio/organ/repertoire/` (newest: "Take Me Out to the Ball Game", 1908)                                      | As credited per tune              | Public domain or GPL-3.0      | New arrangements                                                                                                                      | Code                           |

## Evaluated and not used

| Candidate | Reason                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------- |
| Mixamo    | License does not allow redistributing the raw animation or character files in a public repository |
