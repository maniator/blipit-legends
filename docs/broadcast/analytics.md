# 3D Broadcast — Usage reports

What the game tells Google Analytics about 3D Broadcast, so that fixes start with what players really run into.

- Only the live site (`blipit.net`) reports. Previews, local builds and tests do not, because `src/index.html` loads Google Analytics there only.
- Nothing is sent when Google Analytics is blocked or the device is offline. A start that fails because the player is offline is therefore missing from the reports.
- No player, team or save names, no seeds, nothing anybody typed. Values are fixed codes, numbers and yes/no. `sendEvent` drops any text with a space or a capital letter.
- Google Analytics adds device type, browser, system, screen size and country by itself.
- Vercel Analytics counts page visits only. Its custom events need a paid plan.

## Events

| Event                     | When                                                                       | Details                                                                                     |
| ------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `game_view_chosen`        | Someone switches between Classic and 3D                                    | `view`, `place` (setup or game)                                                             |
| `broadcast_opened`        | 3D starts loading                                                          |                                                                                             |
| `broadcast_ready`         | The picture appears                                                        | `load_seconds`, `load`, `quality`, `camera`, `pace`, `picture`, `time_of_day`, `announcers` |
| `broadcast_failed`        | 3D did not start or stopped                                                | `reason`: download, graphics_lost, crash                                                    |
| `broadcast_unsupported`   | The device cannot show 3D                                                  |                                                                                             |
| `broadcast_performance`   | Every five minutes, and when 3D is left or hidden                          | `watch_seconds`, `fps`, `slow_percent`, `freezes`, `sharpness`, `quality`                   |
| `broadcast_stuck`         | Nothing happens though nobody paused and no decision waits                 | `waiting_for` (game or picture), `stage` (between_innings or mid_inning)                    |
| `broadcast_choice`        | A setting changes, full screen and pop out included                        | `setting`, `choice`                                                                         |
| `broadcast_moment`        | A play is skipped or replayed                                              | `moment`, `play` (homerun, strikeout, …)                                                    |
| `broadcast_download`      | Announcer voices or the offline copy start, finish or fail                 | `item`, `step`                                                                              |
| `broadcast_game_finished` | A game reaches its end in 3D                                               |                                                                                             |
| `broadcast_closed`        | 3D is left or given up on; not sent when the browser closes the page first | `visit_seconds`, `finished`                                                                 |

Add up `watch_seconds` for time spent: it survives a closed page, `visit_seconds` does not. It leaves out time spent paused, after the final out or out of sight, and includes the pop-out window, for which there is no frame rate.

## Seeing them

Google Analytics lists events by name under Reports, Realtime (last 30 minutes) and Reports, Engagement, Events (after a day or so). To see details, register them once under Admin, Data display, Custom definitions, with scope "Event". They count from then on, not backwards.

- As dimensions: `reason`, `quality`, `fps`, `setting`, `choice`, `view`, `moment`, `play`, `item`, `step`, `finished`, `waiting_for`, `stage`
- As metrics: `watch_seconds` and `load_seconds` (seconds), `freezes` (standard)

## Adding an event

1. Add it to `BroadcastEvents` in `src/features/broadcast/analytics/events.ts`, with exact values, never `string`.
2. Call `track("broadcast_moment", { moment: "skip", play: "homerun" })` where it happens. It is safe in the drawing loop, but report a summary rather than every frame: each event name stops after 100 per page load.
3. List it here. Avoid `value`, which Google Analytics keeps for a number of its own. A new detail also has to be registered in Google Analytics (Admin, Custom definitions) before reports can show it.

Reports never influence the game. Do not read anything back from them.
