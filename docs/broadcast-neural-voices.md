# Optional local broadcast voices

## Listening

[Compare the directed calls and earlier takes](broadcast-evidence/directed-calls.mp3). The booth examples use the cue points from the game's mono MP3 files. Each cut keeps its production level. The comparison adds 340 ms between cuts and another half second between groups. The last two clips are isolated pronunciation tests. These edited examples let you hear the performers without the crowd or music.

| Start | Voices         | Listen for                                                                                                                                       |
| ----- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0:00  | Grant and Tess | An ordinary count and a called third strike, followed by the surprise punch-out. Compare the two deep drives, the grand slams and the walk-offs. |
| 0:20  | Miles and Dana | A brighter flight call, the home run and a comparison of the slams. Hear a catch, a near miss and both steal outcomes.                           |
| 0:40  | Studio         | A routine pitch, the strikeout and the flight. Compare the slams and walk-offs. The two steal calls use the lead voice.                          |
| 1:03  | Grant          | Carl Cho, Joel Moreno and Emilio Romero before and after the pronunciation changes.                                                              |

The earlier calls come from `2ec8fb86`. The [nineteen short readings](../src/features/gameplay/broadcast/commentary/performance.ts) cover anticipation, a sudden result and the two analysts' reactions. The Kitten readings use phoneme timing, a pitch curve and stress on selected vowels during synthesis. Varying only the factory style row made little audible difference on the name and score lines. They keep a measured delivery. Studio uses separate Chatterbox prompt, seed and performance choices.

An early walk-off joined the end of “Gone!” to “They win it!” and sounded like an extra consonant. The two Kitten booths now leave another 300 ms between separately performed sentences. An overlong vowel in “slam” and a hiss between “Oh” and “my” also came out in review. The Studio walk-off uses the same approach. Its two sentences have a 370 ms spacer before allowing for the brief silence left in each recording. In the finished MP3 cues, the longest pause between voiced phrases measured 464 ms for Grant, 489 ms for Miles and 477 ms for Studio, using a sample magnitude threshold of 0.012 on a 0–1 scale. The Studio delivery has more force on “Gone!” than either Kitten voice. Device speech will still depend on the listener’s browser and selected voice.

### Speaker and name examples

[Compare the five synthetic speakers and a corrected name](broadcast-evidence/neural-voice-check.mp3). The first four clips came from the production game's preview buttons in Chromium. The remaining clips are direct worker output before the stadium loudspeaker filter. The file joins individual 24 kHz mono readings with 350 ms of silence and encodes them as an 80 kbps MP3. These are listening examples, separate from a continuous game capture.

| Start | Reading                                  | Listening notes                                                                                                                                                                                         |
| ----- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00  | Grant Ellis and Tess Morgan              | The lower lead is brisk. Tess has a clear, contrasting American voice and more space between phrases.                                                                                                   |
| 0:06  | Miles Reed and Dana Brooks               | The same two lines with a brighter lead and a slower, breathier analyst. The reply is about 0.9 s longer.                                                                                               |
| 0:13  | Jon Hayes, Victor Cruz and Andre Bennett | The park announcer introduces a numbered catcher. The lead calls a strikeout and the analyst introduces a matchup. The original dictionary gave Jon the vowel in “junior” and Cruz the vowel in “buzz”. |
| 0:23  | José Peña                                | A shortstop introduction and grand slam. Listen for the “ny” sound. The call is intelligible but the celebration still sounds restrained.                                                               |
| 0:30  | A. O'Neil and Ben Torres, two takes      | The first reading swallows the second syllable of Torres. The corrected reading at 0:33 keeps it. Names can still need a pronunciation override.                                                        |

These judgments come from listening to generated clips and the booth channel of a 3D Radio opening. In that opening, one studio count sounded noticeably brighter and the reply to the introduction ended early. The opening now keeps both recorded turns together when available. The subsequent PA introductions of Dante Lane and Andre Bennett were clear and distinct from the analyst. Physical speaker, headphone and handset comparisons still need separate checks.

## Using the pack

1. In a game, choose Normal, Realistic Broadcast or Slow. Turn up Announcement volume and at least one booth channel.
2. Open **Stadium audio** and choose **Neural (59 MiB)** under Voices. Choose the pairing and press **Download voices**. A selected Device voice on an individual channel still takes priority.
3. When ready, use **Preview** on each channel. **Cancel download** stops the worker. Retry reuses files that pass verification. **Remove pack** removes the dedicated model and worker caches. Device and Studio remain available independently.

Studio remains the default on supported browsers. During commentary, each booth loads one local MP3 of reusable lines. Selecting Neural switches those recordings to the chosen pair even while its worker is unavailable. Studio and both neural pairs have separate recordings. A muted game or an explicit device selection on both channels skips this request.

Only **Download voices** authorizes the model download. The 59 MiB pack gets two files from Hugging Face and loads the remaining resources from the game origin. That request reveals ordinary network metadata to the host. The worker does all synthesis locally, sends no game text to a speech service and persists no generated audio. Device fallback uses the browser's speech service, which can be online. The game labels known online voices in the selector.

## Timing and storage

The [worker](../src/features/gameplay/broadcast/commentary/pack/voiceWorker.ts) uses one CPU thread through ONNX Runtime Web's WASM backend. It does not need WebGPU, cross-origin isolation or a server for inference. The game keeps the GPU available for rendering. This implementation was measured on WASM only.

The [manifest](../src/features/gameplay/broadcast/commentary/pack/manifest.ts) pins the publisher revision, exact byte count and SHA-256 of all nine data files. Every open verifies them again. Files missing after eviction, corruption or an interrupted install need a manual retry. The service worker caches the hashed speech module separately on first use, outside core precaching. A production Chromium session showed no neural payload in the initial precache. After installing, switching to the alternate pair offline played both previews. Removing the pack preserved the game and studio caches.

Only committed plays and known roster information can start preparation. A matching recording can cover a short Classic pitch while the worker prepares the analyst's matchup. For a directed call the mic starts the selected booth's recording on the reveal, even if a plain reading finished first. The worker can spend that time preparing the player name and score. The lead reads that detail if the analyst is muted. Explicit device selections still take priority.

The mic checks exact text, energy, role and PA identity and discards late completions. When there is no directed recording to play, an important reading already in progress has at most 720 ms for the lead or 300 ms for the analyst. A PA cue never waits. The opening can wait up to one second for studio decode or pairing readiness. A late introduction can be omitted. Switching pair, leaving the game, muting or moving to Fast or Instant stops the worker. The audio cache holds at most six short mono turns in memory.

## Measured comparison

Tested on a shared Windows host with a Ryzen 5 5600X and Chromium 149.0.7827.55. A Vite production worker ran the same ten English lines for the two Nano 0.8 variants. The table reports one cold open per variant, Cache Storage use and elapsed time from posting each line to receiving its transferred PCM buffer. It excludes mixer playback. The lines cover a count, grand slam, double, double-play explanation, lead change, uncommon names, pinch hitter, strikeout, baserunning and pitch count.

| Variant                                                          |  Cached data | Cold open |   Mean |       Range |
| ---------------------------------------------------------------- | -----------: | --------: | -----: | ----------: |
| [INT8](https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8) | 61,274,777 B |    4.09 s | 1.06 s | 0.83–1.33 s |
| [FP32](https://huggingface.co/KittenML/kitten-tts-nano-0.8-fp32) | 93,671,901 B |    5.68 s | 1.38 s | 1.07–1.57 s |

FP32 retained the same pronunciation problems on “bases” and “Torres”. INT8 used 32.4 MB less storage and finished the sample set faster. The game UI took 9.13 s to install under heavier load and 5.05 s to reopen offline. These are observations on one machine. In a separate Classic run with the named Lakewood and Riverside fixtures and seed `broadcast-paused`, both prerecorded opening turns finished in about 5.75 s. Under load, a newly synthesized introduction took over two seconds. Short pitches can still use Studio or device fallback, particularly during startup.

In a separate isolated worker test, the largest Chromium renderer's Windows working set went from about 50 MiB before opening to 559 MiB ready and 579 MiB after ten readings. The readings consumed about 13 renderer CPU seconds including test overhead. Disabling both [CPU arena and memory pattern reuse](https://onnxruntime.ai/docs/api/js/interfaces/InferenceSession.SessionOptions.html) yielded 580 MiB after ten readings, so the defaults remain. These figures include the renderer, JS, dictionaries, model and WASM. The 59 MiB figure in the selector describes uncompressed files. This desktop exposed no battery, and these checks do not establish mobile memory safety, power use or sustained frame rate.

## Sources and rights

The [pinned KittenML model](https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/tree/84781d74e29ee25217551556398b42f80593a813) declares Apache 2.0. The worker uses unchanged model files, adapts the [reference input format](https://github.com/KittenML/KittenTTS/blob/main/kittenml/kittentts_legacy/onnx_model.py) and uses only [factory styles](https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/blob/main/config.json). Grant and Tess use Bruno and Luna, Miles and Dana use Leo and Bella, and the PA uses Rosie. Jasper and Hugo sounded lighter than the preferred lead. Kiki sounded too youthful for this booth. All on-air names are fictional. There are no private recordings or cloned broadcasters.

[Misaki JS](https://github.com/CrealikaCom/misaki-js) supplies the English dictionary, tokenizer and pronunciation fallback without eSpeak. Its [third-party notices](https://github.com/CrealikaCom/misaki-js/blob/main/THIRD_PARTY_NOTICES.md), the [ONNX Runtime license](https://github.com/microsoft/onnxruntime/blob/v1.31.1/LICENSE), the [fflate license](https://github.com/101arrowz/fflate/blob/master/LICENSE) and the Apache terms are included in the [shipped notices](../public/licenses/neural-voices.txt). [Supertonic 2](https://huggingface.co/Supertone/supertonic-2/blob/main/LICENSE) was excluded at license review because distribution carries additional downstream use restrictions. It was not benchmarked.
