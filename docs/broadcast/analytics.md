# 3D Broadcast — Usage reports

What the game tells PostHog about 3D Broadcast, so that fixes start with what players really run into.

- Previews, local builds, tests and AI visits do not report, see [../analytics.md](../analytics.md#tests-and-ai-visits).
- Nothing is sent when PostHog is blocked or the device is offline. A start that fails because the player is offline is therefore missing from the reports.
- No player, team or save names, no seeds, nothing anybody typed. Values are fixed codes, numbers and yes/no. `sendEvent` drops any text with a space or a capital letter.
- Every event also says the device type, browser and system.
- Vercel Analytics counts page visits only. Its custom events need a paid plan.

## Events

| Event                     | When                                                                                                                            | Details                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `game_view_chosen`        | Someone switches between Classic and 3D                                                                                         | `view`, `place` (setup or game)                                                                                                                                                                                                                                                               |
| `broadcast_opened`        | 3D starts loading                                                                                                               |                                                                                                                                                                                                                                                                                               |
| `broadcast_ready`         | The picture appears                                                                                                             | `load_seconds`, `load` (first, or again after a change that rebuilds the park), `quality`, and the kept choices: `camera`, `pace`, `picture`, `announcers`, `captions`, `manager`. `time_of_day` is the game's own, set by the league or on the setup page, and no longer a choice made in 3D |
| `broadcast_failed`        | 3D did not start, or broke later                                                                                                | `reason`: download, graphics_lost, crash                                                                                                                                                                                                                                                      |
| `broadcast_unsupported`   | The device cannot show 3D                                                                                                       |                                                                                                                                                                                                                                                                                               |
| `broadcast_performance`   | Every five minutes, and when 3D is left or hidden                                                                               | `watch_seconds`, `fps`, `slow_percent`, `freezes`, `sharpness`, `quality`                                                                                                                                                                                                                     |
| `broadcast_stuck`         | Nothing happens though nobody paused and no decision waits: 30 seconds without a pitch, 4 minutes for a play or the first pitch | `waiting_for` (game or picture), `stage` (between_innings or mid_inning)                                                                                                                                                                                                                      |
| `broadcast_choice`        | A setting changes, full screen, pop out and Manager Mode included. Volumes and shortcuts are not reported                       | `setting`, `choice`                                                                                                                                                                                                                                                                           |
| `broadcast_moment`        | A play is skipped or replayed                                                                                                   | `moment` (skip or replay), `play` (homerun, strikeout, …)                                                                                                                                                                                                                                     |
| `broadcast_download`      | Announcer voices or the offline copy start, finish, fail or are stopped                                                         | `item` (voices or offline_3d), `step`                                                                                                                                                                                                                                                         |
| `broadcast_voices_failed` | This device's announcer voices were given up in this game                                                                       | `reason`: slow, broken                                                                                                                                                                                                                                                                        |
| `broadcast_game_finished` | A game reaches its end in 3D                                                                                                    | `pace`, `manager`                                                                                                                                                                                                                                                                             |
| `broadcast_closed`        | 3D is left or given up on; not sent when the browser closes the page first                                                      | `visit_seconds`, `finished`                                                                                                                                                                                                                                                                   |

Add up `watch_seconds` for time spent: it survives a closed page, `visit_seconds` does not. It leaves out time spent paused, after the final out or out of sight, and includes the pop-out window, for which there is no frame rate. Time spent on a manager decision counts. Stretches under 10 seconds are left out.

Reading them right:

- For how many people finish a game, compare `broadcast_game_finished` with `broadcast_opened`. `broadcast_closed` is missing for everyone who just closed the tab. With `pace` instant, finished does not mean watched.
- The offline copy saves itself 10 seconds after 3D opens, and again after an update. It says whether downloads work, not whether people want them.
- `load_seconds` and `visit_seconds` include time in another tab. Look at the middle value, not the average.
- A device that was once far too slow for the voices is not tried again, so it reports `broadcast_voices_failed` only once.
- When the player files cannot be loaded, 3D shows simple figures and still reports `broadcast_ready`.

## Seeing them

PostHog lists events as they arrive under Activity. Every detail can be used in a chart straight away.

## Adding an event

1. Add it to `BroadcastEvents` in `packages/broadcast/src/analytics/events.ts`, with exact values, never `string`.
2. Call `track("broadcast_moment", { moment: "skip", play: "homerun" })` where it happens. It is safe in the drawing loop, but report a summary rather than every frame: each event name stops after 1,000 per page load.
3. List it here.

Reports never influence the game. Do not read anything back from them.
