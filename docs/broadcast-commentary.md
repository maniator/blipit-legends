# Commentary in Classic and 3D

Use **Announcement volume** as the master for both announcers. In **Stadium audio**, choose the commentary style and the voice and level for each role. A level of zero mutes that speaker. Crowd, ambience and effects have separate controls. Both views share the preferences.

- **TV** leaves space between routine pitches and adds occasional analysis. First hits, extra-base hits, full counts, pitcher workload and late pressure can prompt a reply.
- **Radio** calls every count at Slow, Normal and Realistic Broadcast. It adds the matchup, earlier batting results, outs and occupied bases. Hits and outs live in separate logs, so the booth never guesses which at-bat came last.
- **Fast** favors results and trims the analyst in either style. **Instant** skips voices and stadium sounds. The full written play-by-play stays available at every speed.

### Choosing and trying voices

The studio pair use two original US English roles. **Grant** is the male play-by-play voice. His short calls leave the result clear. **June** is the color commentator. She explains choices, remembers events from this game and occasionally cracks a joke. For example, two outs and a full count with a runner on first can prompt running advice. A full count with nobody on can get a dry aside about another foul.

**Studio + device** is selected initially when Web Audio decoding and MP3 playback are available and the browser's data saver is off. A saved preference takes priority. The menu shows the download size. **Device** cancels a pending studio download. Either role can also use an installed voice independently. **Preview** auditions the selected speaker at the current master and role levels. Press **Stop**, close the panel or press Escape to end a preview. A live call takes priority.

Under **Name pronunciation**, enter the exact player or team name as displayed, fill in **Say it as**, and use **Try name** before saving. For example, try “Ho-zay Pen-ya” for “José Peña”. Choose an entry from **Saved pronunciations** to edit or remove it. Readings stay in this browser. They affect spoken names only. Roster data, statistics, the written log and save files stay unchanged.

## Stadium sound

`useStadiumAudio` owns a single mixer across view changes. Classic schedules impacts alongside its ball animation and drops pending cues on restore, pause, hide, speed or mode change. In 3D, the renderer samples the ball or moving player for stereo position. A glove pop marks the catch and a second pop marks the pitcher's return catch. A forced finish, replay, hidden tab or skipped play cannot trigger a late scoring cheer. The home crowd waits for the same reveal threshold as the scorebug.

The ambience slider includes outdoor sound, occasional dugout voices and the opening PA line. Effects cover the bat, glove, backstop, footsteps, slides and umpire. Classic reserves field calls for Slow. Before pitch release a close full count can build crowd anticipation. The 3D viewer takes defensive catch times from the same fielder assignments as the glove animation. A foul that misses the backstop makes no mesh sound.

The original v1 glove and bat recordings have roughly 228 ms and 54 ms of room tone before their first attacks. Playback starts at 224 ms and 50 ms respectively. Those offsets were measured against the decoded files at 44.1 kHz and should be rechecked when replacing either recording. Output latency still depends on the browser and audio device.

## How a call works

- `useGameCommentary` listens once per committed event batch in both views. The game provider keeps the original accessible log while suppressing a second spoken reading of that log.
- `broadcast/commentary/plan.ts` selects the lead call and at most one follow-up. It looks up the batter, runner and pitcher from the pre-play roster and reads the count, score, hits and strikeout totals from the resulting state. A stable hash varies the wording without advancing the simulation generator. Matching alternate takes rotate after a completed reading.
- In Slow, Realistic Broadcast and Fast 3D playback, `useOutcomeCue` waits for the renderer to display the result for that exact play. The scoreboard, commentary and special music share this signal. Scoring plays, side changes and finals wait for the settled frame. A skipped play drops its pending audio. Fast keeps its regular pitch interval and drops any outstanding call if the next play arrives first.
- Classic uses the planner’s estimated timing. A double play waits for the relay. A steal waits for the throw. A substitution needs no pitch. The lead voice finishes before the analyst begins. Pauses vary from 210 to 310 ms on routine exchanges, 320 ms on a full count, and 400 to 540 ms for heightened calls.
- Optional in-flight reactions convey only the observed trajectory. A walk-up can announce the next hitter or a confirmed batting-order slot from one through nine. The slot is independent of the jersey number. The PA shares the lead level and yields to the next call. Skipping an introduction cancels only that introduction.
- Pausing, muting, changing speed, restoring, leaving the game or hiding the tab discards pending speech. A new manager move can still be called while autoplay is paused. A stale browser callback cannot resume an abandoned call. The exchange times out 7.6 seconds after its scheduled start if the speech engine stalls.

## Voice availability and testing

The studio MP3 contains locally generated neural readings. See the [recording and rights notes](broadcast-assets.md#generated-speech-and-licensing) and [voice comparison](broadcast-voice-comparison.md). The browser plays these through Web Audio. No account or external service is required. The service worker can cache the pack after first use. A blocked or incomplete download falls back to device speech.

When an optional local neural renderer is active, the game can prepare dynamic names, counts, statistics and substitutions from already committed facts. Preparation never predicts the next pitch. The cache holds at most six mono turns, each at most seven seconds long. The mixer checks for a matching reading only at the scheduled cue. A late result cannot interrupt a later play. An explicit name preview can wait for rendering.

Device pairing prefers local US English voices, distinguishes the two roles where possible and honors individual selections. If only online voices are available, the browser may send text to its speech service. Accent, pronunciation, timing and offline availability depend on the engine. On hosts without usable synthesis, the studio pack can still call counts, results, ties and changes of lead. The written log and scoreboard remain necessary for arbitrary names, exact scores and uncommon situations on those hosts.

### Full Classic radio listening test, December 18, 2026

[Hear the complete nine-inning game](broadcast-evidence/classic-radio.mp3) (9:50.84, mono, 56 kbit/s). The Visitors beat the Locals 2–1. Each side had six hits. Playwright started the exhibition fixture with seed `broadcast-paused` in headless Chromium 145.0.7632.6 at 1280 × 800. The run used Classic, Normal speed, Radio, both announcers at 100%, master 90%, crowd 55%, ambience 48%, effects 85% and alerts off. The browser listed no speech voices. This is a stress test of the 91-take, 1,698,093-byte pack before the follow-up edits below.

The recorder tapped both Web Audio outputs into a browser media stream. The decoded MP3 peaked at −2.5 dBFS. We logged 217 studio starts, 197 on play-by-play and 20 on color, across 48 different takes. An independent listener reviewed the same game. These are listening landmarks in the downloadable file.

| Time      | What to listen for                                                                                                                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:01–0:11 | Counts are clear over the crowd. The opening strike recording recurs 26 times across the game.                                                                                                       |
| 0:18–0:56 | Groundouts and popups sound alike across adjacent plate appearances. The change of sides is hard to follow by ear.                                                                                   |
| 2:35–2:50 | A triple prompts an explanation of how a fly ball could bring the runner home. A single follows, and June acknowledges the new lead.                                                                 |
| 6:27–6:54 | A two-strike foul prompts survival advice. A runner at third leads to discussion of the first and second outs. The tying single needs a clearer score update.                                        |
| 7:24–7:31 | Four clipped phrases obscure the end of a comment, a catch and two counts. The recorder clock also fell behind during this passage. The capture cannot isolate browser playback from recording loss. |
| 9:20–9:46 | A stolen base puts the tying run in scoring position. The lead and analyst alternate through the final out. The exact final score needs a working dynamic voice.                                     |

Listening prompted alternate readings for common outs and consecutive two-strike fouls, explicit one-run hits, tie and lead-change replies in late innings, and recorded Classic inning and winner announcements when no device voice is listed. The original recording is retained for comparison. The initial 0–1 strike added a stray vowel, a 3–1 take clipped the first consonant, and one foul sounded like “foul wall”. Retakes resolved those issues. The analyst's “three and oh” was also replaced for diction. The late solo homer was shortened to the clean “A solo home run!” The revised slam and walk-off are clear, though the endings still sound restrained.

The recording does not test physical speakers, headphones, mobile hardware, operating-system speech, custom-name accuracy, or the optional neural renderer. A repeat run on independent hardware is needed to verify the changes and the clipped passage.

### Earlier 39-take comparison, December 18, 2026

- [Full count, loaded bases and grand slam](broadcast-evidence/studio-exchanges.mp3) is a 12.44-second **scripted fixture**. The actual planner and audio player ran in headless Chromium 149 with no listed speech voices. The 763,053-byte pack took 147 ms from the click to observing a ready decoder on an intercepted local asset response. No network latency is included. Start timestamps and decoded durations give gaps of 262 and 405 ms between speakers. The recorded MP3 peaked at −5.7 dBFS. The two speakers are distinct. An early take spelled out “gone” and another blurred “three”. Both were rejected.
- [Infield single and double-play analysis](broadcast-evidence/studio-gameplay.mp4) is a 16.5-second excerpt from live 3D gameplay. Hear the catcher, return toss, bat, fielder, applause, lead and analyst. The single and double-play-opportunity takes were captured before unrelated home-run and umpire retakes.
- [Line drive, called strike and dugout](broadcast-evidence/field-gameplay.mp4) is a separate 17.6-second live run with the final pack. The crowd reacts to the catch and the umpire follows the next called strike.

The gameplay runs used the exhibition fixture teams, seed `broadcast-paused`, Realistic Broadcast, Low graphics and automatic camera. Playwright drove Chromium 149.0.7827.55 at 1440 × 900 on Windows with an RTX 3060 via ANGLE D3D11. The recordings combine timestamped browser frames with mono taps of the game's Web Audio outputs. The taps use browser clocks for alignment. Each clip has a short end fade. They omit any system speech and do not measure speaker latency, stereo imaging or rendering throughput. The two uncompressed bus mixes peaked at −6.53 and −7.37 dBFS. The background loop has discernible voices and repeats after about 21 seconds. Some calls sound understated. Physical speaker, headphone, mobile and custom-name listening checks remain open.

A Classic browser run started with no audio requests. Selecting the pack and unmuting while paused fetched only the booth. Resuming fetched each enabled stadium sound once. After 15 source starts, switching to 3D and back while paused left the count at 15, preserved the enabled pack and kept effects at 0.95. A separate round trip with an open panel exposed a stale expanded menu. After the fix, the panel opens correctly, the crowd stays at 0.4 and Home → Resume restores Wide and Low.

### Technology and regression checks

Offline CPU generation used the stock [Chatterbox models and documented scripts](broadcast-assets.md#generated-speech-and-licensing). Process startup through model loading took 42.1 s for the initial lead run and 60.8 s for the analyst. The initial lead run took a median 21.91 s per take (median audio length 2.04 s). The selected analyst takes took a median 12.72 s (median audio length 2.68 s). Runs shared the host with other work. Rendering reusable lines ahead of time avoids per-pitch inference and large model downloads.

Tests replay three full simulation seeds with the written log discarded, compare Classic and 3D plans and assert no simulation RNG change. Other tests exercise delayed reveals, decoding failures, missing voices, blocked autoplay, mute, mode changes, interruption between speakers and a stalled audio source. Additional live-device checks are still needed before calling the result professional quality.
