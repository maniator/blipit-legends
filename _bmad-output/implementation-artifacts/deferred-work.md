# Deferred Work

Small leftovers from reviews and testing. Bigger items are stories in [epics.md](../planning-artifacts/epics.md). When you fix one, delete its line in the same pull request. "Not confirmed" means it was reported and nobody has checked it in the code yet.

## Accessibility

- **Vector logo.** The logo is a sharp PNG now (story 7.1). A true vector version still has to be drawn.
- **Contrast, tier 3.** The less important low-contrast text was never listed in `docs/style-guide.md` (story 9.1).

## 3D Broadcast

### Fix first

- **The crowd gives a hit away.** With two outs and two strikes, the hit cheer can start about 4 seconds before the result, and the "anticipate" sound plays too often. Both are at the end of `directBuildUp` in `timeline/direction.ts`.
- **A 3D download that stalls never times out** (`offline/fetchCode.ts`, `renderer/characters/assets.ts`, `ballpark/crowd/library.ts`).
- Corner infielders move less on home runs than on other fly balls, which hints at the result. Not confirmed.

### Players

- Umpires, catchers and batters have few habits.
- The hitter's front foot snaps on the turn into the box in a few plays. Not confirmed.
- At Fast speed, two hitters can overlap in the dugout door. Not confirmed.
- A pitcher who breaks for first out of the delivery twists the feet for a few frames (`BROADCAST_SEED=3000`). Not confirmed.
- A left-handed hitter's wrist turns too fast as the bat drops. Not confirmed.
- Heavy builds have hips and thighs that are too wide and swollen bent arms. Check after story 12.3. Not confirmed.
- Two opponents can share a face, and teams of more than 20 can have twins. Not confirmed.
- White flecks on the catcher's leg guards, a gray road uniform that is too light by day, and "Jr." and very long names on backs. Not confirmed.

### Park and picture

- At night, players have one soft shadow instead of several.
- Wish: a faint streak behind the ball in wide shots.
- A home run to straight center lands in front of the black batter's eye. Not confirmed.
- A pitching change opens on a nearly empty mound for about 8 seconds. Not filmed.

### Sound and announcers

- After some walk-offs Walt says twice that they win it. Scores of eleven or more are not spoken. Not confirmed.

### Graphics, controls and loading

- The "Now batting" card appears when you replace one of your batters while your team is in the field (`graphics/buildGraphics.ts`).
- A tab left open through an update can load a newer media file, because the file names carry no version.
- When the player files fail to load, simple figures appear and usage reports count it as a normal start.
- The opening leaves out the starters' ERA on phones, its dugout shot doesn't match the lineup shown, and skipping it also skips the first pitch. Not confirmed.
- At Brisk speed the next play can cut "Due up" short. Not confirmed.
- The seat picker needs scrolling on phones. Not confirmed.
- On a computer without a graphics card, the page freezes on return from a hidden tab with Picture-in-Picture open. Not confirmed.

## Regular game

Only crashes, lost data and wrong scores are still fixed in today's engine. Everything else goes on the list "Fixes that must carry over" in the [new engine PRD](../planning-artifacts/new-engine/prd.md), which is the only copy.

Fixed in batch [#384](https://github.com/maniator/blipit-legends/pull/384). Delete these when it merges:

- The game of an abandoned season can still count toward it.
- A batter who reaches on a bunt fielder's choice isn't recorded as that runner.

Still to be added to the PRD's list. Delete each one when it is there:

- **Seeds are worse than the PRD says.** It lists `review-1` and `review-2`. Also, `worldseries2026` and `worldseries2027` play the same game, and very long seeds all become 0. Two different seed texts should be two different games, whatever their length or signs.
- A sacrifice bunt that scores a run gives the batter no RBI.
- "Save current game" during a season game makes a copy that isn't linked to the season. Finishing the copy stores its career stats a second time (story 18.10).
- React logs an error when a manager decision runs out: `DecisionPanel` updates the game inside a state updater. The skip itself works.

Idea, not decided: allow another manager decision in the same at-bat after a successful steal.

## Usage reports

- Decided: the privacy note doesn't ask for consent to analytics cookies. Look at this again before advertising in Europe; see the risks in [#314](https://github.com/maniator/blipit-legends/pull/314).

## Ideas not picked yet

Nobody has approved these:

- A "Previously" card when resuming a save
- Field wear that grows by inning
- A bat boy and fresh baseballs
- Season stakes in the opening (needs story 19.2)
- Day turning to night during a game (rebuilds the whole park, so it could freeze)
- Win probability (needs the new engine's odds)
- A home run derby
