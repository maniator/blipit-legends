# Usage reports

What the game tells PostHog. What 3D Broadcast reports is in [broadcast/analytics.md](broadcast/analytics.md).

- The live site (`blipit.net`) and staging report. Previews, local builds, tests, robots and AI visits do not, see [below](#tests-and-ai-visits). Every event says which site it came from in `environment`: `production`, `staging` or `preview`, by the address of the page. Leave the last two out of every chart about players with "is not", because events from before 2026-12-23 have no `environment`. `public/visits.js` decides all of that, for the game and the help pages; the game reaches it through `sendEvent` and `sendPageView` (`src/shared/utils/analytics.ts`).
- No cookies and no person profiles. Nothing is recorded, and no id kept on the device, without a yes to the question [below](#recordings). Each page load gets a random id that is forgotten when the page closes, or after a day. Help opened inside a game shares the game's id.
- Reports go to `https://e.gumlark.com`, the address all of the studio's sites share. It is a proxy that PostHog runs. To change it, change `SERVER` in `public/visits.js`.
- Nothing is sent when the browser asks not to be tracked (Global Privacy Control or Do Not Track), is a robot, blocks PostHog or is offline.
- No player, team or save names, no seeds, nothing anybody typed. `sendEvent` drops any text with a space or a capital letter, but that is a second check: only pass fixed codes. Pages are reported by their route, `/teams/:teamId/edit`, without the id.
- Reports never influence the game. Do not read anything back from them.

Every event also carries the release that sent it (`version`, the number in `package.json`, and `sha`, the short commit; the page hands both to `visits.js` on its script tag), whether it runs as an installed app (`installed`: `yes`, `no`), the page, the kind of device (phone, tablet, desktop), browser, system, the site the visitor came from (never the page on it) and plain `utm_source`, `utm_medium` and `utm_campaign` tags. Vercel Analytics, which counts page visits only, does report the country. PostHog gets no location: `$geoip_disable` is on, and the PostHog project must be set to drop IP addresses.

| Event               | When                                                                                         | Details                                                                                                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `$pageview`         | A page of the game or the help opens                                                         | `came_from` (`outside`, `game`, `help`)                                                                                                                                                                                                                                                                     |
| `engaged`           | Once per page load, at the player's first order or after half a minute of play               | `engaged_by` (`command`, `play`)                                                                                                                                                                                                                                                                            |
| `session_end`       | The page is hidden or closed after a game ran in front of the player                         | `seconds`, `final` (whether the page was closing)                                                                                                                                                                                                                                                           |
| `link_clicked`      | A link to another site of the studio is followed                                             | `link` (`gumlark`)                                                                                                                                                                                                                                                                                          |
| `game_started`      | A new exhibition or league game begins. Continuing a save is not a start                     | `manager` (`on`, `off`), `view` (`classic`, `broadcast`), `engine` (`new`, `classic`)                                                                                                                                                                                                                       |
| `game_finished`     | The last out of a game played here, including one continued from a save                      | `manager`, `view`, `engine`, `continued` (`yes`, `no`)                                                                                                                                                                                                                                                      |
| `game_stuck`        | A Classic game shows no new pitch for a minute though nobody paused it and no question waits |                                                                                                                                                                                                                                                                                                             |
| `manager_decisions` | Manager Mode asked questions since the last report                                           | `shown`, `answered`, `passed`, `timed_out`                                                                                                                                                                                                                                                                  |
| `league_started`    | A season begins                                                                              | `teams`, `games`, `managed` (`yes`, `no`), `how` (`generated`, `picked`: with the player's own teams, `next`: a later season)                                                                                                                                                                               |
| `league_finished`   | The last game of a season has been played                                                    | `teams`, `games`                                                                                                                                                                                                                                                                                            |
| `league_abandoned`  | A season is given up                                                                         | `teams`, `games`, `played_percent`                                                                                                                                                                                                                                                                          |
| `team_saved`        | A custom team is saved, or teams are imported (once per file)                                | `how` (`new`, `edit`, `import`)                                                                                                                                                                                                                                                                             |
| `save_failed`       | A save could not be opened, imported or exported                                             | `action` (`open`, `import`, `export`), `reason` (`missing`, `newer`, `damaged`, `no_engine`, `missing_team`, `unreadable`, `other`)                                                                                                                                                                         |
| `storage_full`      | The device has no space for something. Once per kind and page load                           | `what` (`game`, `team`, `season`, `stats`, `voices`, `offline_3d`, `announcers`, `open` when the database could not even be opened, or `erased` when the browser then threw away everything that was saved), `used_mb` (what BlipIt itself takes up, rounded to 10; missing where the browser does not say) |
| `storage_freed`     | A player removes a download in the "Free up space" window                                    | `item` (`voices`, `offline_3d`, `announcers`)                                                                                                                                                                                                                                                               |

- `came_from` says whether a page load is an arrival. The first page of a load goes by the site before it, and a page that is loaded again counts as a move inside the site. Pages opened later in the same load are always `game`.
- `seconds` is the time so far in this page load during which a game was running where the player could see it, in Classic or 3D. Paused, finished and hidden games don't count; a decision that waits for an answer does. The event is sent again each time the page is hidden, so use the highest number of a visit and never add them up. `final` says that the page was closing when this was sent. Many pages, most of all on phones, are hidden first and closed later without another report, so don't count closed pages with it.
- An order (`command`) is an answer to a manager's question or a substitution. Skipping a question is not one.
- A page that stays open for more than a day, or starts to be recorded, goes on as another visit, without a second `engaged`. The share of engaged visits is therefore a little low.

League games simulated without being opened are not counted as games.

- `engine` says which engine plays the game. `continued` says that the game was opened again, from a save or after the page was reloaded. A game reloaded before its first save was stored starts over, which is another start.
- `manager_decisions` counts the questions Manager Mode asked since the last such report, and is sent when a game ends or is left and when the page is hidden. Add the numbers up. A question can be shown in one report and answered in the next. One that is dropped, because Manager Mode was switched off, has no outcome, and a reload shows it once more.
- `games` is how many each team plays before any playoffs. A season that ends in another tab is reported there. Seasons finished or given up before this was added have no `league_started`.
- `save_failed` is about what the player tried to do. A game that is open in another tab is no failure. `open` includes the game that goes on by itself after a reload.
- `game_stuck` is sent once per place where a game stops, only while the page can be seen. 3D has `broadcast_stuck`.

## Tests and AI visits

The owner decided on 2026-12-22 that visits by tests and AI don't count. `public/visits.js` sorts every visit out before anything is sent, for PostHog and Vercel Analytics alike.

- An automated browser sends nothing on any site, nor does a robot. A preview or a local build sends nothing.
- `?count=off` on any page sends nothing from that browser tab until it is closed, on every page of that site. An AI or a tester who uses an ordinary browser opens the live and the staging site with it, in every new tab.
- `?count=test` does the opposite for that tab: it counts even an automated browser or a preview, with the true `environment` and with `is_test: true`. Add `&utm_source=setup_` and a word. Use it only to check the counting itself, in as few visits as that takes. It never overrides a browser that asks not to be tracked. Leave `is_test` out of every chart about players. Vercel Analytics can't mark a test, so it never counts one.
- Both are kept in `sessionStorage`, so they never switch counting off for the person whose browser it is.

## Reading the numbers

- A finish means the game ran to its end. Games play themselves, also in a hidden tab, so it does not show that somebody watched. `engaged` and `session_end` do.
- Finishes divided by starts is a trend, not an exact rate. A game continued from a save can finish days after it started, and a league game left halfway starts over, which counts as another start.
- `manager` and `view` are the settings at that moment, and people can switch both during a game. Do not split the finish rate by them.
- A game replayed from an older save counts as finished again. Offline play and blocked trackers are missing.
- Without a yes to recording, PostHog calls every page load a new person, and each help page read outside a game is one. Do not read its "unique users" as people, nor use its new, returning or retention numbers.
- `storage_full` misses devices that were also offline, and files that the service worker keeps in the background. How much space a device has left is not in it: browsers do not tell.
- `/stats` counts twice when it moves on to a team's stats. What is reported while a page closes, such as `broadcast_closed`, can carry the next page.

## Errors

`src/shared/utils/reportErrors.ts` tells PostHog's error tracking about errors that nothing in the game catches, those behind the "something went wrong" page, and those the game logs with `appLog.error` before it goes on. They are sent like the events above: no cookies, nothing for a browser that asks not to be tracked.

- An error is sent as its type, the place in our code and a short fixed text: the beginning of a message that browsers write themselves, or an error code. Anything else can hold a name or a whole save, so it is left out; the place in the code tells those errors apart.
- Errors from browser extensions are not sent. Errors on the help pages are sent too, with the address of the page. Errors inside workers are not covered yet. A page load sends each error once, and ten at most.
- The help pages have no source maps, so a place in their code stays hard to read.
- A write that fails because the device is full is not sent as an error, because `storage_full` counts it.
- PostHog reads the source maps from the live site, so no upload key is needed. They are public, like the code. After a new release the maps of the old one are gone, so an error first seen from an old copy of the game stays unreadable.
- The first 100,000 errors a month are free, shared by all of the studio's projects.

## Recordings

`src/features/recording/` asks a player once, on the home screen, whether we may remember their device and record their screen. The owner approved the question and what a recording shows on 2026-12-22. `QUESTION_IS_ON` in `switch.ts` turns the question and the recording off; an id kept earlier is then still used until its 180 days are over.

- Before a yes, and after a no, everything stays as described above. A no given in one tab also stops the others. Only the answer itself is kept, for 180 days, under `blipit:recordingAnswer`. The player can change it on the home screen at any time.
- After a yes, `visits.js` keeps one random id with the answer, so returning players can be told from new ones, and `recorder.ts` loads PostHog's recorder (about 150 KB) from our own files.
- `masking.ts` hides all text but numbers (scores, counts, averages; no more than three digits in one piece of text), all fields and every attribute that isn't needed to draw the page. Words that are always the same can be shown with `SHOWN_IN_RECORDINGS`; never use it where a name can appear. The 3D picture is not recorded.

Staging never asks and never records. PostHog records only while session replay is on in its project settings. The free recordings are shared by all of the studio's projects, so keep a spending limit on them. Children: the UK's Children's Code covers online games that children are likely to use and wants the private choice as the default, which it is here; the US children's law (COPPA) covers sites aimed at children, or that know a user is under 13, which as we read it is not this one. So the question tells anyone under 16 to say no. This was read on 2026-12-22 and is not legal advice.

Recording more, or showing more of the screen, needs the owner's yes and a change to the Privacy section of `help-site/src/content/docs/saves.mdx`.

New events and details show up in PostHog by themselves. When adding one, list it here and check that the Privacy section of `help-site/src/content/docs/saves.mdx` still covers it.

Google Analytics was used until December 2026. Its old numbers are still there; the two count differently, so do not compare across the switch. `public/visits.js` removes the cookies it left.
