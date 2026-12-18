# Local speech comparison, December 18, 2026

The game keeps device speech for live names, scores, radio detail and unsupported plays. The optional [TV booth](broadcast-commentary.md#listening-evidence-december-18-2026) supplies 39 reviewed, pre-rendered clips via a 763,053-byte same-origin MP3. No inference runtime, voice checkpoint or cloud service is required for those clips.

## Listening test

I auditioned each selected line and listened to [two exchanges captured from the game’s player](broadcast-evidence/studio-exchanges.mp3). The stock Chatterbox lead has a brighter, more variable delivery. Its first home-run takes were too flat. The selected grand slam puts more stress on the last two words. A separate Chatterbox Turbo voice responds at a measured pace. One early model take spelled “gone” letter by letter. It was rejected.

Kokoro’s deeper lead sounded clear on counts and strikeouts. Its grand slam had much the same emphasis as its routine pitch. Its analyst sounded fluid and distinct. I preferred the retaken Chatterbox call for the big moment. These are listening judgments on generated audio. No external listener panel or broadcast-quality certification was involved.

For a fictional pronunciation check I used “José Peña Junior comes up to face A. O’Neil the Third.” Both local neural models gave Peña an audible “ny” sound. Kokoro paused longer after the initial. The installed Microsoft Zira Desktop voice sounded closer to “Peena” and left long gaps between short calls. I used the Windows speech synthesizer directly for that comparison. None of these sample names are built into the game’s voice pack. Speech for arbitrary roster names remains dependent on device support.

## Local generation timings

I ran the same six [original prompts](../scripts/broadcast-voices.json) with stock voices on the Windows host CPU. Values are generation time / resulting untrimmed audio duration, in seconds. Timings exclude writing the WAV. The host was shared with other work. This is a small feasibility check.

| Prompt                                           | Chatterbox or Turbo | Kokoro first pass | Kokoro repeat |
| ------------------------------------------------ | ------------------: | ----------------: | ------------: |
| Three balls, two strikes                         |        18.67 / 2.32 |       2.96 / 2.78 |   1.81 / 2.78 |
| Analyst on bases loaded                          |        17.71 / 4.00 |       2.32 / 3.79 |   2.54 / 3.78 |
| Grand slam                                       |        21.34 / 2.44 |       1.41 / 2.04 |   1.47 / 2.04 |
| Analyst on a new lead                            |        11.93 / 2.28 |       1.19 / 2.01 |   1.23 / 2.01 |
| Swinging strikeout                               |        20.19 / 1.60 |       1.55 / 2.26 |   1.55 / 2.26 |
| Analyst on a single potentially scoring a runner |        12.72 / 2.56 |       1.16 / 2.03 |   1.19 / 2.03 |

- **Chatterbox** used the [documented stock checkpoints and generation settings](broadcast-assets.md#generated-speech-and-licensing). Initial lead and analyst process startup through model load took 42.1 and 60.8 seconds respectively. The grand slam uses the selected retake. A separate pronunciation run took 31.55 seconds to render 3.16 seconds of speech.
- **Kokoro** used [Sherpa ONNX](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) 1.13.8 with the [Kokoro v1.0 multilingual archive](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2) and [Apache-2.0 model](https://huggingface.co/hexgrad/Kokoro-82M). The archive was 349,886,476 bytes. I chose CPU, three threads, US English lexicon, speed 1, lead `am_michael` (16) and analyst `af_heart` (3). Process imports and initialization took 2.55 seconds, of which 2.13 seconds were model setup. A pronunciation line ran between passes. The second pass rendered 14.91 seconds in 9.79 seconds, yet the first full-count line still took 1.81 seconds. A new call would have to wait for that inference unless generated earlier. Any preparation during a 3D play would need to respect skips, pauses and the actual reveal signal.
- **Windows Zira** rendered the combined name, full-count and grand-slam text to an 11.75-second WAV in 0.14 seconds after the synthesizer was initialized. No desktop voice file is distributed.

## Browser checks

- Headless Chromium 149 and installed headless Chrome 158 reported no [speech voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/voiceschanged_event) at startup or after 1.8 seconds, including after voice-list changes. A desktop voice being present did not guarantee Web Speech exposure. Both engines validated a minimal WebAssembly module and returned an NVIDIA Ampere WebGPU adapter. I did not run neural inference in either browser. The [Kokoro.js implementation](https://github.com/hexgrad/kokoro/blob/main/kokoro.js/README.md) and [quantized ONNX weights](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/main/onnx) remain options for a separate opt-in experiment. Native CPU figures above cannot predict WASM, WebGPU or phone latency.
- Chromium 149 played the studio pack through Web Audio without a listed default voice. The local response and decode check took 147 ms from user click to observing ready state. The two recorded speaker transitions measured 262 and 405 ms. Neither the capture nor the browser test required an external synthesis service.
- Windows Playwright WebKit 26 exposed neither Web Audio nor speech synthesis. Running the same booth fixture returned `unavailable` and left no pending speech. This checks fallback behavior. Safari device testing remains open. Edge and Firefox terminated during headless launch on this host. Physical-device pronunciation, installed-PWA caching, battery use and speaker balance remain unverified.

Kokoro’s faster generation makes it a candidate for future names and other dynamic lines if a separate opt-in is justified. Its archive and initialization cost, the risk of late calls and the lack of browser-device benchmarks favor the small pre-rendered booth for this change.
