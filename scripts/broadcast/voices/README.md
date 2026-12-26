# Studio voices

`node scripts/broadcast/voices/build-pack.mjs` assembles the optional voice download in `public/broadcast/voices/` (110.2 MB, not committed) from four npm tarballs pinned by version and SHA-512. The app fetches it from its own site only when the user asks for it, checks every file, and keeps it in Cache Storage. Set `BROADCAST_VOICES=skip` to leave it out of a build; the app then offers the device's own voices.

## Contents

| Part                      | Source                                                     | License                                           |
| ------------------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| Kokoro-82M v1.0, 8-bit    | npm `kokoro-q8-shards@1.0.0` (from `onnx-community` on HF) | Apache-2.0                                        |
| Three voice styles        | npm `kokoro-js@1.2.1`                                      | Apache-2.0                                        |
| ONNX Runtime, WebAssembly | npm `onnxruntime-web@1.31.1`                               | MIT                                               |
| Phonemizer                | npm `phonemizer@1.2.1`                                     | Apache-2.0, contains eSpeak NG (GPL-3.0-or-later) |

The files are used unmodified. The joined model has the SHA-256 that `kokoro-q8-shards` states for the original (`fbae9257…1478`); Hugging Face was not reachable to compare it at the source.

## Why these voices

Measured on six baseball lines, 8-bit model. "Range" is the spread between the 10th and 90th percentile of pitch, in semitones: higher is livelier. Word errors come from Moonshine Tiny, a small speech recognizer, and include its own mistakes ("9" for "nine"), so only large differences mean anything.

| Voice                   | Median pitch | Range | Word errors | Decision                                        |
| ----------------------- | ------------ | ----- | ----------- | ----------------------------------------------- |
| `am_michael`            | 118 Hz       | 7.7   | 9.9%        | Warm but flat on big calls; half of the blend   |
| `am_fenrir`             | 142 Hz       | 11.2  | 11.3%       | Most expressive; the other half                 |
| `am_puck`               | 116 Hz       | 9.1   | 14.1%       | Rejected: least intelligible                    |
| fenrir + michael, 50/50 | 131 Hz       | 9.2   | 9.9%        | **Walt**, leaning to fenrir as excitement grows |
| `am_eric`               | 165 Hz       | 14.9  | not run     | **Jim**: a lighter, younger man than Walt       |
| `af_heart`              | 199 Hz       | 7.3   | 8.5%        | Not used: Walt's partner is a man               |
| `af_bella`              | 197 Hz       | 7.9   | 11.3%       | Rejected: less clear than heart                 |

Walt is a blend, so he is not any existing voice. Neither imitates a real broadcaster.

`am_eric` was measured later, on other lines (5th to 95th percentile for the range); the recognizer read six lines of his without a mistake.

## Speed

Work per second of speech, in headless Chromium on a 4-core cloud machine:

| Setup                                  | Ratio |
| -------------------------------------- | ----- |
| One thread (no cross-origin isolation) | 1.1   |
| Two threads (isolated)                 | 0.67  |
| Four threads (isolated)                | 0.42  |

Without isolation, computers reporting 8 GB or more run two copies of the model side by side (about 900 MB for the whole page). The first play took 13 seconds to prepare from a cold start. **Phones have not been measured.** If eight lines in a row arrive late, the booth moves to the device voice, once, and says so.

## Pronunciation

`voice/phonemes.ts` converts eSpeak's symbols to the alphabet Kokoro was trained on, and pins the generated roster names eSpeak gets wrong. Every generated city, nickname, first name and surname was checked by reading its phonemes.
