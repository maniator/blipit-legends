# Usage reports

What the game tells PostHog. What 3D Broadcast reports is in [broadcast/analytics.md](broadcast/analytics.md).

- Only the live site (`blipit.net`) reports. Previews, local builds and tests do not. `public/visits.js` decides that, for the game and the help pages; the game reaches it through `sendEvent` and `sendPageView` (`src/shared/utils/analytics.ts`).
- No cookies, nothing saved on the device, no recordings, no person profiles. Each page load gets a random id that is forgotten when the page closes, or after a day. Help opened inside a game shares the game's id.
- Nothing is sent when the browser asks not to be tracked (Global Privacy Control or Do Not Track), is a robot, blocks PostHog or is offline.
- No player, team or save names, no seeds, nothing anybody typed. `sendEvent` drops any text with a space or a capital letter, but that is a second check: only pass fixed codes. Pages are reported by their route, `/teams/:teamId/edit`, without the id.
- Reports never influence the game. Do not read anything back from them.

Every event also carries the page, the kind of device (phone, tablet, desktop), browser, system, the site the visitor came from (never the page on it) and plain `utm_source`, `utm_medium` and `utm_campaign` tags. Vercel Analytics, which counts page visits only, does report the country. PostHog gets no location: `$geoip_disable` is on, and the PostHog project must be set to drop IP addresses.

| Event           | When                                                                     | Details                                                  |
| --------------- | ------------------------------------------------------------------------ | -------------------------------------------------------- |
| `$pageview`     | A page of the game or the help opens                                     |                                                          |
| `game_started`  | A new exhibition or league game begins. Continuing a save is not a start | `manager` (`on`, `off`), `view` (`classic`, `broadcast`) |
| `game_finished` | The last out of a game played here, including one continued from a save  | `manager` (`on`, `off`), `view` (`classic`, `broadcast`) |

League games simulated without being opened are not counted.

## Reading the numbers

- A finish means the game ran to its end. Games play themselves, also in a hidden tab, so it does not show that somebody watched.
- Finishes divided by starts is a trend, not an exact rate. A game continued from a save can finish days after it started, and a league game left halfway starts over, which counts as another start.
- `manager` and `view` are the settings at that moment, and people can switch both during a game. Do not split the finish rate by them.
- A game replayed from an older save counts as finished again. Offline play and blocked trackers are missing.
- PostHog calls every page load a new person, and each help page read outside a game is one. Do not read its "unique users" as people, nor use its new, returning or retention numbers.
- `/stats` counts twice when it moves on to a team's stats. What is reported while a page closes, such as `broadcast_closed`, can carry the next page.

New events and details show up in PostHog by themselves. When adding one, list it here and check that the Privacy section of `help-site/src/content/docs/saves.mdx` still covers it.

Google Analytics was used until December 2026. Its old numbers are still there; the two count differently, so do not compare across the switch. `public/visits.js` removes the cookies it left.
