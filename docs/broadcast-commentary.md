# Commentary in Classic and 3D

Use **Announcement volume** to adjust or mute the voices. Open **Stadium audio** in either view to choose a commentary style and set separate crowd, ambience and effects levels. Setting a level to zero mutes it. These preferences stay with you when you switch views.

- **TV** leaves space between routine pitches and adds occasional analysis. Choose **Voices → Studio + device** for the optional 746 KiB pack. **Device** is the default. Selecting it again cancels the pack and any pending download.
- **Radio** calls every count at Slow, Normal and Realistic Broadcast. It adds the matchup, earlier batting results, outs and occupied bases. Hits and outs live in separate logs, so the booth never guesses which at-bat came last.
- **Fast** favors results and trims the analyst in either style. **Instant** skips voices and stadium sounds. The full written play-by-play stays available at every speed.

The local pack has 20 play-by-play and 19 analyst clips. It covers selected TV calls at Normal and Slow, including full counts, hits, steals, double plays and home runs. Typed facts choose both takes. A two-out full count with a runner at first can prompt running advice. With the bases loaded the analyst can explain the cost of a walk. A change of lead gets a different reply from a tie. Device speech handles dynamic names, management decisions, late score updates, inning transitions, final results and the detailed radio feed. Both roles may use the device if the pack is still loading or blocked.

## Stadium sound

`useStadiumAudio` owns a single mixer across view changes. Classic schedules impacts alongside its ball animation and drops pending cues on restore, pause, hide, speed or mode change. In 3D, the renderer samples the ball or moving player for stereo position. A glove pop marks the catch and a second pop marks the pitcher's return catch. A forced finish, replay, hidden tab or skipped play cannot trigger a late scoring cheer. The home crowd waits for the same reveal threshold as the scorebug.

The ambience slider includes outdoor sound, occasional dugout voices and the opening PA line. Effects cover the bat, glove, backstop, footsteps, slides and umpire. Classic reserves field calls for Slow. Before pitch release a close full count can build crowd anticipation. The 3D viewer takes defensive catch times from the same fielder assignments as the glove animation. A foul that misses the backstop makes no mesh sound.

The original v1 glove and bat recordings have roughly 228 ms and 54 ms of room tone before their first attacks. Playback starts at 224 ms and 50 ms respectively. Those offsets were measured against the decoded files at 44.1 kHz and should be rechecked when replacing either recording. Output latency still depends on the browser and audio device.

## How a call works

- `useGameCommentary` listens once per committed event batch in both views. The game provider keeps the original accessible log while suppressing a second spoken reading of that log.
- `broadcast/commentary/plan.ts` selects the lead call and at most one follow-up. It looks up the batter, runner and pitcher from the pre-play roster and reads the count, score, hits and strikeout totals from the resulting state. A stable hash varies the wording without advancing the simulation generator. No text classifier or language service runs.
- In Slow, Realistic Broadcast and Fast 3D playback, `useOutcomeCue` waits for the renderer to display the result for that exact play. The scoreboard, commentary and special music share this signal. Scoring plays, side changes and finals wait for the settled frame. A skipped play drops its pending audio. Fast keeps its regular pitch interval and drops any outstanding call if the next play arrives first.
- Classic uses the planner’s estimated timing. A double play waits for the relay. A steal waits for the throw. A substitution needs no pitch. The lead voice finishes before the analyst begins, with a brief pause between them.
- Pausing, muting, changing speed, restoring, leaving the game or hiding the tab discards pending speech. A new manager move can still be called while autoplay is paused. A stale browser callback cannot resume an abandoned call. The exchange times out 7.6 seconds after its scheduled start if the speech engine stalls.

## Voice availability and testing

The game prefers installed English voices and uses a second voice when available. It expands common generational suffixes for spoken player names and retains accents. Pronunciation still depends on the speech engine. A browser fallback may use a network voice when it has no local one. The studio pack runs in Web Audio with no model, external service or API key. The service worker can cache it after first use. No sound is queued while waiting for an unlock gesture. When neither service can play a line, the written log remains available.

### Listening evidence, December 18, 2026

- [Full count, loaded bases and grand slam](broadcast-evidence/studio-exchanges.mp3) is a 12.44-second **scripted fixture**. The actual planner and audio player ran in headless Chromium 149 with no listed speech voices. The 763,053-byte pack took 147 ms from the click to observing a ready decoder on an intercepted local asset response. No network latency is included. Start timestamps and decoded durations give gaps of 262 and 405 ms between speakers. The recorded MP3 peaked at −5.7 dBFS. The two speakers are distinct. An early take spelled out “gone” and another blurred “three”. Both were rejected.
- [Infield single and double-play analysis](broadcast-evidence/studio-gameplay.mp4) is a 16.5-second excerpt from live 3D gameplay. Hear the catcher, return toss, bat, fielder, applause, lead and analyst. The single and double-play-opportunity takes were captured before unrelated home-run and umpire retakes.
- [Line drive, called strike and dugout](broadcast-evidence/field-gameplay.mp4) is a separate 17.6-second live run with the final pack. The crowd reacts to the catch and the umpire follows the next called strike.

The gameplay runs used the exhibition fixture teams, seed `broadcast-paused`, Realistic Broadcast, Low graphics and automatic camera. Playwright drove Chromium 149.0.7827.55 at 1440 × 900 on Windows with an RTX 3060 via ANGLE D3D11. The recordings combine timestamped browser frames with mono taps of the game's Web Audio outputs. The taps use browser clocks for alignment. Each clip has a short end fade. They omit any system speech and do not measure speaker latency, stereo imaging or rendering throughput. The two uncompressed bus mixes peaked at −6.53 and −7.37 dBFS. The background loop has discernible voices and repeats after about 21 seconds. Some calls sound understated. Physical speaker, headphone, mobile and custom-name listening checks remain open.

A Classic browser run started with no audio requests. Selecting the pack and unmuting while paused fetched only the booth. Resuming fetched each enabled stadium sound once. After 15 source starts, switching to 3D and back while paused left the count at 15, preserved the enabled pack and kept effects at 0.95. A separate round trip with an open panel exposed a stale expanded menu. After the fix, the panel opens correctly, the crowd stays at 0.4 and Home → Resume restores Wide and Low.

### Technology and regression checks

Offline CPU generation used the stock [Chatterbox models and documented scripts](broadcast-assets.md#generated-speech-and-licensing). Process startup through model loading took 42.1 s for the initial lead run and 60.8 s for the analyst. The initial lead run took a median 21.91 s per take (median audio length 2.04 s). The selected analyst takes took a median 12.72 s (median audio length 2.68 s). Runs shared the host with other work. Rendering reusable lines ahead of time avoids per-pitch inference and large model downloads. Kokoro WASM/WebGPU and Piper remain research options. They were not benchmarked on this device.

Tests replay three full simulation seeds with the written log discarded, compare Classic and 3D plans and assert no simulation RNG change. Other tests exercise delayed reveals, decoding failures, missing voices, blocked autoplay, mute, mode changes, interruption between speakers and a stalled audio source. Additional live-device checks are still needed before calling the result professional quality.
