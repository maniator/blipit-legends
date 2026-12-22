# Usage reports

What the game tells Google Analytics, besides the page visits it counts by itself. What 3D Broadcast reports is in [broadcast/analytics.md](broadcast/analytics.md).

- Only the live site (`blipit.net`) reports. Previews, local builds and tests do not, because `src/index.html` loads Google Analytics there only.
- Nothing is sent when Google Analytics is blocked or the device is offline.
- No player, team or save names, no seeds, nothing anybody typed. `sendEvent` (`src/shared/utils/analytics.ts`) drops any text with a space or a capital letter, but that is a second check: only pass fixed codes.
- Reports never influence the game. Do not read anything back from them.

| Event           | When                                                                     | Details                                                  |
| --------------- | ------------------------------------------------------------------------ | -------------------------------------------------------- |
| `game_started`  | A new exhibition or league game begins. Continuing a save is not a start | `manager` (`on`, `off`), `view` (`classic`, `broadcast`) |
| `game_finished` | The last out of a game played here, including one continued from a save  | `manager` (`on`, `off`), `view` (`classic`, `broadcast`) |

League games simulated without being opened are not counted.

## Reading the numbers

- A finish means the game ran to its end. Games play themselves, also in a hidden tab, so it does not show that somebody watched.
- Finishes divided by starts is a trend, not an exact rate. A game continued from a save can finish days after it started, and a league game left halfway starts over, which counts as another start.
- `manager` and `view` are the settings at that moment, and people can switch both during a game. Do not split the finish rate by them.
- A game replayed from an older save counts as finished again. Offline play and blocked trackers are missing.

A new detail has to be registered in Google Analytics (Admin, Custom definitions, scope "Event") before reports can show it, and counts from then on. Do not call one `value`, a name Google Analytics keeps for itself. When adding an event, check that the Privacy section of `help-site/src/content/docs/saves.mdx` still covers it.
