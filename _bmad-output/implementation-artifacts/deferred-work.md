# Deferred Work

Small leftovers from reviews and testing. Bigger items are stories in [epics.md](../planning-artifacts/epics.md). When you fix one, delete its line in the same pull request. "Not confirmed" means it was reported and nobody has checked it in the code yet.

## Accessibility

- **Contrast, tier 3.** The less important low-contrast text was never listed in `docs/style-guide.md` (story 9.1).
- On small screens and at high zoom, the fixed volume bar covers most of a focused button. `scroll-padding-bottom` with the bar's height would help.
- Starting a season disables its button, which loses the keyboard focus (`NextSeasonButton`, `NextChampionBanner`).
- Season setup: the groups of radio buttons and checkboxes have no names for screen readers.
- League pages have no `main` landmark, every page has the same title, and a champion banner's label leaves out its record and date.

## Saves

- Importing a bundle with an active season checks for teams that are taken outside the season lock (`saveStore.ts`). No screen uses this import yet; fix it before one does.

## 3D Broadcast

File names are relative to `packages/broadcast/src/`.

### Fix first

- **A 3D download that stalls never times out** (`offline/fetchCode.ts`, `renderer/characters/assets.ts`, `renderer/ballpark/crowd/library.ts`).
- Corner infielders move less on home runs than on other fly balls, which hints at the result. Not confirmed.

### Players

- Feet: ANIM-6 (no foot skating) is still open in `docs/broadcast/requirements.md`. Measure it over full games, now that batches 377 and 384 are in.
- Umpires, catchers and batters have few habits.
- The hitter's front foot snaps on the turn into the box in a few plays. Not confirmed.
- On a walk-off home run, infielders stay 0.5 to 0.6 m from the batter's way ([#392](https://github.com/maniator/blipit-legends/pull/392)). Check after story 12.16.
- A pitcher who breaks for first out of the delivery twists the feet for a few frames (`BROADCAST_SEED=3000`). Not confirmed.
- A left-handed hitter's wrist turns too fast as the bat drops. Not confirmed.
- A left-handed batter's own body is cut too deeply at three moments. `ownBody.test.ts` only tries 60 moments and misses them, found while testing [#449](https://github.com/maniator/blipit-legends/pull/449).
- Shirt numbers aren't shown on the 3D lineup card (after story 19.21).
- Heavy builds have hips and thighs that are too wide and swollen bent arms. Check after story 12.3. Not confirmed.
- Two opponents can share a face, and teams of more than 20 can have twins. Not confirmed.
- White flecks on the catcher's leg guards, a gray road uniform that is too light by day, and "Jr." and very long names on backs. Not confirmed.
- A team imported without an abbreviation shows "BL" on its jersey in the team editor, but its initials in 3D (`scene/teamLooks.ts`), so the automatic stripes can differ too (story 21.15).

### Park and picture

- At night, players have one soft shadow instead of several.
- No test keeps the light level of night games on Low quality (story 13.5).
- Wish: a faint streak behind the ball in wide shots.
- A home run to straight center lands in front of the black batter's eye. Not confirmed.
- A pitching change opens on a nearly empty mound for about 8 seconds. Not filmed.

### Sound and announcers

- After some walk-offs Walt says twice that they win it. Scores of eleven or more are not spoken. Not confirmed.

### Graphics, controls and loading

- The "Now batting" card appears when you replace one of your batters while your team is in the field (`components/graphics/buildGraphics.ts`).
- A tab left open through an update can load a newer media file, because the file names carry no version.
- When the player files fail to load, simple figures appear and usage reports count it as a normal start.
- The opening leaves out the starters' ERA on phones, its dugout shot doesn't match the lineup shown, and skipping it also skips the first pitch. Not confirmed.
- At Brisk speed the next play can cut "Due up" short. Not confirmed.
- The seat picker needs scrolling on phones. Not confirmed.
- On a computer without a graphics card, the page freezes on return from a hidden tab with Picture-in-Picture open. Not confirmed.

## Regular game

Only crashes, lost data and wrong scores are still fixed in today's engine. Everything else goes on the list "Fixes that must carry over" in the [new engine PRD](../planning-artifacts/new-engine/prd.md), which is the only copy.

Idea, not decided: allow another manager decision in the same at-bat after a successful steal.

From the review of [#437](https://github.com/maniator/blipit-legends/pull/437): after a league game ends, `/game` opens no save in its place, on purpose. So an exhibition game that was left earlier isn't offered by "Resume Current Game" after a reload, only by "Load Saved Game". Now that league games have their own page, that rule could go.

In a Mixed season, a generated team can get the same nickname or abbreviation as one of the player's own teams, which look alike on a phone's schedule. Let the next version of the team generator (19.15) skip the words those teams use.

From the review of [#448](https://github.com/maniator/blipit-legends/pull/448):

- The choices of a substitute, a pinch hitter and a starting pitcher don't show shirt numbers yet.
- A second tab that still has an old roster can leave two teammates in the same number until the app loads again.

From the review of [#441](https://github.com/maniator/blipit-legends/pull/441), for the new engine: nobody leaps in vain for a ball out of reach, and the play-by-play doesn't tell about a leap that misses.

## Usage reports

- Decided: the privacy note doesn't ask for consent to analytics cookies. Look at this again before advertising in Europe; see the risks in [#314](https://github.com/maniator/blipit-legends/pull/314).

## Highlights after a 3D game

From the game review of [#400](https://github.com/maniator/blipit-legends/pull/400):

- Highlights can't be paused.
- Sound and full screen can't be reached while highlights run, except by leaving them.

## Team logos

From the code review of story 21.10:

- Once a team is deleted, its finished seasons draw it in automatic colors with the mascot from its name, and career stats and saved games show no logo for it. Saving the colors and mascot when a season ends would fix the seasons.

## Home page and leagues

From the reviews of story 19.39, all older than that change:

- The leagues page lists the leagues in play by when they were started, and home by when they were played last. The same order on both would be easier to follow.
- After a change of page the keyboard focus is on nothing, and the tab's title is the same on every page, so a screen reader doesn't say that the page changed.

## Leagues in two tabs

From the code review of story 19.28, older than that change. Not confirmed:

- In a browser without Web Locks, a tab can write older standings over those another tab has just stored. The next game of those teams, or opening the season again, puts it right, but a season that has just ended keeps them. `settleSeason` could compare with the stored team records instead of the ones the tab knows.

## A full device

From the game review of story 16.18:

- When the database can't be opened, the notice says so, but the teams and setup pages behind it still say "No custom teams yet", and a season page stays on "Loading…".
- On a 360 by 640 phone the notice covers part of Play Ball on the setup page until it is dismissed.

## Ideas not picked yet

Nobody has approved these:

- A "Previously" card when resuming a save
- Field wear that grows by inning
- A bat boy and fresh baseballs
- Season stakes in the opening (needs story 19.2)
- Day turning to night during a game (rebuilds the whole park, so it could freeze)
- Win probability (needs the new engine's odds)
- A home run derby
