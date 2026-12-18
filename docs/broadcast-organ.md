# Ballpark organ

Open **Stadium audio** and raise **Music** to hear the organ. It starts off. **Mute** preserves the selected level. **Unmute** restores it or starts at 60% if the slider was at zero. Music uses its own saved level and mute, independent of the menu, announcements, alerts, effects, crowd and outdoor ambience. The crowd slider sets how loudly the stands answer a musical prompt.

## Timing and playback

In Classic, use **Normal** or **Slow**. In 3D, use **Realistic Broadcast** or **Slow** with motion enabled. **Fast** and **Instant** skip the organ. Both views score the same committed results. The home team gets run, home-run and victory music. A visiting win closes more quietly. A new two-strike threat in a close game can earn a short suspense figure. Repeated fouls at the same count leave space for the booth.

Classic waits for contact and starts a response near the end of the pitch. An audible tune can use up to ten seconds before the next automatic pitch, including time already occupied by speech and the inning change. A silent browser adds no wait. Manual play and manager decisions remain under the viewer's control. In 3D, the performance follows an entire transition across camera changes. The stands lift their hands ahead of the clap and respond on the audio clock.

Commentary, PA and umpire calls lower the music while the voice is active. An unexpectedly short cut releases a chord over 70 ms. The final tune can ring out after the beds stop. Muting, leaving play or closing the last visible window stops the sound. Picture-in-Picture uses the same game mixer wherever the browser supports it. After the game shell is available offline, the local instrument needs no connection or recording cache.

## Music and recording inventory

The [score book](../src/features/gameplay/broadcast/audio/repertoire.ts) and [inning interludes](../src/features/gameplay/broadcast/audio/inningTunes.ts) contain 71 arrangements. They comprise 24 batter entrances, 18 four-bar interludes, two openings, one stretch, four run and four home-run stingers, two home victories, two quieter closings, six strikeout turns, three defensive replies and five suspense figures. Five interludes leave two bars to the stands. Each family cycles independently through its entire book before repeating. Home team IDs set the starting rotation, key, swing, drawbar brightness and rotary-speaker rate. No simulation random numbers, player statistics or stored game data change.

All music apart from the stretch melody is original project writing. The stretch uses the first eight bars of the refrain of **Take Me Out to the Ball Game**, music by Albert Von Tilzer, words by Jack Norworth, published by The York Music Co. in 1908. The [Library of Congress sheet music, page 4](https://www.loc.gov/static/classroom-materials/baseball-across-a-changing-nation/documents/take.pdf#page=4) supplies the melody. The [U.S. Copyright Office identifies this work as public domain in the United States](https://blogs.loc.gov/copyright/2026/03/taking-copyright-out-to-the-ball-game-a-closer-look-at-baseballs-most-famous-tunes/). The arrangement transposes the melody from D to C before applying each park's key, adds original pedal bass and offbeat chords in triple time and releases the last note before the next cut. No song lyrics, third-party arrangement, recorded organ, soundfont or recorded singer ships.

The [arranger](../src/features/gameplay/broadcast/audio/score.ts) voices three parts. The [synthesizer](../src/features/gameplay/broadcast/audio/tonewheel.ts) renders a local 22,050 Hz mono buffer with separate manuals, pedal stops, key percussion, rotary modulation, field reflections and a tapered ending. The source, original music, performance code and arrangements use the [project license](../LICENSE). No paid service or separate music download is required.

The [crowd answers](../src/features/gameplay/broadcast/audio/audience.ts) use the existing CC0 recordings of [applause by jayfrosting and cheers by jasinski](broadcast-assets.md#stadium-atmosphere-audio) from `public/broadcast/audio/v1/`. The clap attacks use changing excerpts starting at 523, 756, 1061 and 863 ms, a high-pass treatment, synthesized hand transients and short decays. A response cheer begins at 1030 ms in the existing recording with a new attack and release. The synthesized transients also work with a cold offline cache. No additional recording is redistributed.

During ordinary play, the [mixer](../src/features/gameplay/broadcast/audio/index.ts) rotates through six parts of the same 4.5-second CC0 applause recording. The different start positions and short gain envelopes vary how the stands arrive and settle on consecutive outs without changing the play or the organ's timing.

## Audition

With the repository dependencies and FFmpeg installed, run the following from the repository root. Use a new output path for each audition.

```sh
yarn tsx scripts/audition-broadcast-organ.ts /tmp/organ.wav Comets
```

The command writes a 62-second listening reel and prints cue times. It renders the same notes and answer patterns as the app with both buses raised for easy listening. It omits the rest of the mix, including voice ducking. Compare another home team by changing the last argument. Verify final levels, spacing and repetition during complete games with both commentary styles.
