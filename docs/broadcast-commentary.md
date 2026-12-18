# Commentary in Classic and 3D

Use **Announcement volume** to adjust or mute the voices. Field effects, ambience and crowd volume are separate. Slow, Normal and Realistic Broadcast include occasional analysis and leave some routine pitches silent. Fast favors results and trims the analyst. Instant skips speech. The full written play-by-play stays available at every speed.

## How a call works

- `useGameCommentary` listens once per committed event batch in both views. The game provider keeps the original accessible log while suppressing a second spoken reading of that log.
- `broadcast/commentary/plan.ts` selects the lead call and at most one follow-up. It looks up the batter, runner and pitcher from the pre-play roster and reads the count, score, hits and strikeout totals from the resulting state. A stable hash varies the wording without advancing the simulation generator. No text classifier or language service runs.
- In Realistic Broadcast and Slow 3D playback, `useOutcomeCue` waits for the renderer to display the result for that exact play. The scoreboard, commentary and special music share this signal. Scoring plays, side changes and finals wait for the settled frame. A skipped play drops its pending audio.
- Classic and Fast 3D use the planner’s estimated timing. A double play waits for the relay. A steal waits for the throw. A substitution needs no pitch. The lead voice finishes before the analyst begins, with a brief pause between them.
- Pausing, muting, changing speed, restoring, leaving the game or hiding the tab discards pending speech. A new manager move can still be called while autoplay is paused. A stale browser callback cannot resume an abandoned call. The exchange times out 7.6 seconds after its scheduled start if the speech engine stalls.

## Voice availability and testing

The browser supplies English speech synthesis. The game prefers the device’s installed English voices, honors the local default and uses a second voice when available. One voice can cover both roles with different pacing and pitch. If no local English voice is listed, a browser-provided fallback may use a network service. Unsupported browsers keep the written log. No model download, API key or account is required by the game.

The commentary tests run three full simulation seeds with the log discarded. They compare every Classic and 3D call, check the final winner and assert that commentary leaves the simulation generator unchanged. Timing tests compare scheduled calls with playback progress and simulate both an immediate reveal and a 20-second delay before a result frame. Browser speech tests use simulated voices and timers. Listening quality, pronunciation of custom names, speaker balance and offline voice availability still need device checks. See the [voice and asset inventory](broadcast-assets.md) for alternative engines and licensing notes.
