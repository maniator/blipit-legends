# Usage reports

What the game tells PostHog. What 3D Broadcast reports is in [broadcast/analytics.md](broadcast/analytics.md).

- Only the live site (`blipit.net`) reports. Previews, local builds and tests do not. `public/visits.js` decides that, for the game and the help pages; the game reaches it through `sendEvent` and `sendPageView` (`src/shared/utils/analytics.ts`).
- No cookies and no person profiles. Nothing is recorded, and no id kept on the device, without a yes to the question [below](#recordings). Each page load gets a random id that is forgotten when the page closes, or after a day. Help opened inside a game shares the game's id.
- Reports go to `https://e.gumlark.com`, the address all of the studio's sites share. It is a proxy that PostHog runs. To change it, change `SERVER` in `public/visits.js`.
- Nothing is sent when the browser asks not to be tracked (Global Privacy Control or Do Not Track), is a robot, blocks PostHog or is offline.
- No player, team or save names, no seeds, nothing anybody typed. `sendEvent` drops any text with a space or a capital letter, but that is a second check: only pass fixed codes. Pages are reported by their route, `/teams/:teamId/edit`, without the id.
- Reports never influence the game. Do not read anything back from them.

Every event also carries the page, the kind of device (phone, tablet, desktop), browser, system, the site the visitor came from (never the page on it) and plain `utm_source`, `utm_medium` and `utm_campaign` tags. Vercel Analytics, which counts page visits only, does report the country. PostHog gets no location: `$geoip_disable` is on, and the PostHog project must be set to drop IP addresses.

| Event           | When                                                                     | Details                                                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `$pageview`     | A page of the game or the help opens                                     |                                                                                                                                                                                                                                                                                                             |
| `game_started`  | A new exhibition or league game begins. Continuing a save is not a start | `manager` (`on`, `off`), `view` (`classic`, `broadcast`)                                                                                                                                                                                                                                                    |
| `game_finished` | The last out of a game played here, including one continued from a save  | `manager` (`on`, `off`), `view` (`classic`, `broadcast`)                                                                                                                                                                                                                                                    |
| `storage_full`  | The device has no space for something. Once per kind and page load       | `what` (`game`, `team`, `season`, `stats`, `voices`, `offline_3d`, `announcers`, `open` when the database could not even be opened, or `erased` when the browser then threw away everything that was saved), `used_mb` (what BlipIt itself takes up, rounded to 10; missing where the browser does not say) |
| `storage_freed` | A player removes a download in the "Free up space" window                | `item` (`voices`, `offline_3d`, `announcers`)                                                                                                                                                                                                                                                               |

League games simulated without being opened are not counted.

## Reading the numbers

- A finish means the game ran to its end. Games play themselves, also in a hidden tab, so it does not show that somebody watched.
- Finishes divided by starts is a trend, not an exact rate. A game continued from a save can finish days after it started, and a league game left halfway starts over, which counts as another start.
- `manager` and `view` are the settings at that moment, and people can switch both during a game. Do not split the finish rate by them.
- A game replayed from an older save counts as finished again. Offline play and blocked trackers are missing.
- Without a yes to recording, PostHog calls every page load a new person, and each help page read outside a game is one. Do not read its "unique users" as people, nor use its new, returning or retention numbers.
- `storage_full` misses devices that were also offline, and files that the service worker keeps in the background. How much space a device has left is not in it: browsers do not tell.
- `/stats` counts twice when it moves on to a team's stats. What is reported while a page closes, such as `broadcast_closed`, can carry the next page.

## Errors

`src/shared/utils/reportErrors.ts` tells PostHog's error tracking about errors that nothing in the game catches, those behind the "something went wrong" page, and those the game logs with `appLog.error` before it goes on. They are sent like the events above: live site only, no cookies, nothing for a browser that asks not to be tracked.

- An error is sent as its type, the place in our code and a short fixed text: the beginning of a message that browsers write themselves, or an error code. Anything else can hold a name or a whole save, so it is left out; the place in the code tells those errors apart.
- A write that fails because the device is full is not sent as an error, because `storage_full` counts it.
- Errors from browser extensions are not sent. Errors inside workers and on the help pages are not covered yet. A page load sends each error once, and ten at most.
- PostHog reads the source maps from the live site, so no upload key is needed. They are public, like the code. After a new release the maps of the old one are gone, so an error first seen from an old copy of the game stays unreadable.
- The first 100,000 errors a month are free, shared by all of the studio's projects.

## Recordings

`src/features/recording/` asks a player once, on the home screen, whether we may remember their device and record their screen. The owner approved the question and what a recording shows on 2026-12-22. `QUESTION_IS_ON` in `switch.ts` turns the question and the recording off; an id kept earlier is then still used until its 180 days are over.

- Before a yes, and after a no, everything stays as described above. A no given in one tab also stops the others. Only the answer itself is kept, for 180 days, under `blipit:recordingAnswer`. The player can change it on the home screen at any time.
- After a yes, `visits.js` keeps one random id with the answer, so returning players can be told from new ones, and `recorder.ts` loads PostHog's recorder (about 150 KB) from our own files.
- `masking.ts` hides all text but numbers (scores, counts, averages; no more than three digits in one piece of text), all fields and every attribute that isn't needed to draw the page. Words that are always the same can be shown with `SHOWN_IN_RECORDINGS`; never use it where a name can appear. The 3D picture is not recorded.

PostHog records only while session replay is on in its project settings. The free recordings are shared by all of the studio's projects, so keep a spending limit on them. Children: the UK's Children's Code covers online games that children are likely to use and wants the private choice as the default, which it is here; the US children's law (COPPA) covers sites aimed at children, or that know a user is under 13, which as we read it is not this one. So the question tells anyone under 16 to say no. This was read on 2026-12-22 and is not legal advice.

Recording more, or showing more of the screen, needs the owner's yes and a change to the Privacy section of `help-site/src/content/docs/saves.mdx`.

New events and details show up in PostHog by themselves. When adding one, list it here and check that the Privacy section of `help-site/src/content/docs/saves.mdx` still covers it.

Google Analytics was used until December 2026. Its old numbers are still there; the two count differently, so do not compare across the switch. `public/visits.js` removes the cookies it left.
