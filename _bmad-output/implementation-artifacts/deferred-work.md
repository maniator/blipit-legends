# Deferred Work

Small leftovers from reviews and testing. Bigger items are stories in [epics.md](../planning-artifacts/epics.md). When you fix one, delete its line in the same pull request.

## Accessibility Sprint 2

- **Vector logo.** The logo is a sharp PNG now (story 7.1). A true vector version still has to be drawn.
- **Contrast, tier 3.** The less important low-contrast text was never listed in `docs/style-guide.md` (story 9.1).
- **One 11px text is left** in `LeagueSetupWizard/index.tsx`, below the 12px minimum (story 8.1).

## League Mode v1

Goals 2 to 6 of Phase 4 shipped in May 2026: shared status components, the leagues page, the setup wizard, the season pages and season games on the game page. So did the "Continue" banner on Home. Two parts did not:

- **Locked team editor.** The database refuses roster edits during a season, but the editor doesn't show it. Part of story 19.2 (D-03).
- **"Auto" badge** next to generated teams in the team list.

## 3D Broadcast

### Players

- Left-handers can wear the glove on the wrong hand in celebrations.
- A shouting mouth can freeze open.
- Low quality has no moving faces.
- Umpires, catchers and batters have few habits.

### Park and picture

- Hills look blocky. At night, trees and hills are too bright and players have a single shadow.
- Bullpens are empty.
- The ball is small in wide shots.

### Sound and announcers

- With two outs and two strikes, the crowd's hit cheer can start about 4 seconds before the result. The "anticipate" sound also plays too often. Both are in `timeline/direction.ts`.
- Organ tunes are too long for Brisk and Fast speed.

### Controls and loading

- The "Now batting" card appears when you replace one of your batters while your team is in the field.
- A 3D download that stalls never times out, and a tab left open through an update can load a newer media file.
- The question about announcer voices should go away once recorded voices are in (story 14.4).
- "Watch from" should move into the More menu (stories 14.3 and 14.7).

## Regular game

Reported on `master` while reviewing the 3D work, and not all confirmed in the code yet. Check each against the new engine first (epic 18): only crashes, lost data and wrong scores are still fixed in today's engine.

- The game of an abandoned season can still count toward it.
- Seeds are cut at a hyphen or space, so `review-1` and `review-2` play the same game (`rng.ts`).
- At Instant speed the console shows "failed to update progress" save conflicts.
- Replaced players vanish from the batting stats, so the hits don't add up.
- A sacrifice bunt counts as an at-bat.
- "Save current game" during a season game makes a save that isn't linked to the season.
- A batter who reaches on a bunt fielder's choice isn't recorded as that runner.
- Starter teams walk too rarely and strike out too often (4.7% and 28.6%, and still 4.2% and 27% with story 16.9).
- Home has no Resume button after the app is closed and reopened.
- React may log an error when a manager decision is skipped automatically. Not confirmed.
- Idea, not decided: allow another manager decision in the same at-bat after a successful steal.

## Usage reports

- The privacy note doesn't ask for consent to analytics cookies. The note itself is approved; see the risks in [#314](https://github.com/maniator/blipit-legends/pull/314).

## Ideas not picked yet

From the list of 3D ideas of 2026-12-21. Nobody has approved these: a "Previously" card when resuming a save, more field wear by inning, a bat boy and fresh baseballs, season stakes in the opening, day turning to night during a game, and win probability.
