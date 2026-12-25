---
name: blipit-game-review
description: Plays Blipit Legends the way a fan would and judges the result, for the regular game and for 3D Broadcast. Use for a "game review" of a pull request, build or feature, or when asked whether the game looks, sounds, plays or feels right. Covers realism against televised baseball, Manager Mode, pacing, phone and desktop use, and the owner's known complaints. It complements bmad-code-review, which reads the code; this one plays the game.
---

# Blipit game review

A code review asks whether the code is right. A game review asks whether the game is good. You play it, look at it moving, and report what a fan or a manager would notice.

**The bar for 3D, in the owner's words:** sitting at a TV, you would not know this from a real Yankees and Red Sox game.
**The bar for the regular game:** a baseball fan finds nothing wrong, and someone on a phone is never stuck.

## Rules

- **Whoever wrote the change does not review it.** If that is you, say so at the top of the report and call it a self-check.
- **Play first, then read the diff.** Reading first tells you what to see.
- **Every finding has evidence:** a screenshot, a film sheet, a log line or a measurement, and how to get there again (seed, screen, inning or play number).
- **Say what you did not judge.** Without a graphics card you cannot judge frame rate. You cannot hear. Emulated phones are not phones. A guess written as a check is worse than a gap.
- **Report, don't fix.** Findings go to the author. Presentation never changes game rules, results or seeds.
- One reviewer does all of this and takes each point of view in turn. Start subagents or party mode only when the person asks for them.

## 1. Choose the size

Read the pull request's title, description and list of changed files, nothing more yet. Write down in one sentence what a player should notice.

| Size      | When                                                             | What to do                                                                                                                     |
| --------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **None**  | Docs, tooling, tests: nothing a player can see                   | Say so in one line. Done.                                                                                                      |
| **Small** | One screen, panel, message or setting                            | Use that screen on `small-phone`, `phone-wide` and `desktop`. Try the wrong thing too. No full game.                           |
| **Game**  | Rules, odds, stats, saves, Manager Mode, speed, the regular view | One managed game to the end on `phone`, one watched game on `desktop`. Odds changed: add the calibration run (step 4).         |
| **3D**    | One part of 3D: movement, camera, crowd, sound, overlay          | Film the plays that show it, at least three of each, wide and upright. Play one managed inning in 3D on `phone` and `desktop`. |
| **Full**  | A 3D merge to master, or a change across several parts           | Everything under Game and 3D, day and night, plus one complete managed game in 3D.                                             |

Take the smallest size that covers what changed. State it in the report.

Then pick two or three people from [references/reviewers.md](references/reviewers.md), such as a TV director, an umpire or a first-time player, and read what they check. They decide what to film and play. A Small change needs one or two.

## 2. Run the build

Check out the pull request's latest commit in its own worktree, so editing or other work does not reload the page, and note the commit.

```bash
yarn install --immutable                 # don't link another checkout's node_modules: two dev servers then share one cache
yarn vite --port 5199 --host 127.0.0.1   # film.mjs needs this dev server
```

When a review is part of a stack, identify the exact base and commits in the checked-out worktree before judging anything. #536's workspace/package and Turborepo changes are merged to `master`; #537 is the engine-package cutover based on that work. Review only what is present in the tested commit, and compare "new" versus "already there" against that PR's actual merge target; verify the current merge target rather than relying on this status note.

For engine cutover or save-opening changes, test older saves, migration and export paths, and league games that cannot be played. The #537 cutover removes the earlier-engine runtime fallback; do not assume a failed engine-package load will continue in the compatibility engine.

Offline use, downloads and file sizes only show in a production build: `yarn build && yarn vite preview`. Without one, list them under "Not judged".

`play.mjs --url` also takes the address of a Vercel preview that opens without signing in. Keep the merge target running too (another worktree and port): when something looks wrong, check whether it was already wrong there.

## 3. Play

`scripts/play.mjs` plays a real game in a browser, answers the manager's decisions and saves screenshots, the play-by-play and `report.json`. A managed regular game takes about a minute.

```bash
S=/path/to/a/checkout/with/this/skill/.agents/skills/blipit-game-review/scripts   # an older branch may not have it
node $S/play.mjs --url http://127.0.0.1:5199 --screen phone --manage --out /tmp/review/phone
node $S/play.mjs --url http://127.0.0.1:5199 --screen desktop --out /tmp/review/desktop
node $S/play.mjs --url http://127.0.0.1:5199 --view 3d --screen phone --manage --innings 1 --out /tmp/review/3d-phone   # about 2 minutes an inning
```

`scripts/film.mjs` films chosen 3D plays as contact sheets. Green times mean the result is already known. `plays.txt` lists the plays it went through, with their numbers and camera shots; `--plays list` lists the whole game. The same seed gives the same plays, numbers and cameras each time. Film the whole play first, then the part that matters again with `--from`, `--to` and more `--fps`; most faults show only the second time. Drawing takes one to three seconds a frame without a graphics card.

```bash
node $S/film.mjs --plays homerun,double,steal --each 3 --out /tmp/review/film
node $S/film.mjs --plays 59 --from 18 --to 20 --fps 15 --close batter --out /tmp/review/close
```

At most two 3D runs at a time on a machine without a graphics card. Both scripts want a new `--out` folder for every run, take `--help`, and use `CHROMIUM_PATH` when it is set. If 3D is not in the checkout yet, `--view 3d` says that it did not open.

**Then open the pictures.** "No problems measured" only covers what a script can measure. Look at every screenshot and film sheet at full size.

**Then use what changed.** `play.mjs` only starts an exhibition game and answers its decisions. Saves, leagues, the team editor and anything else need a short Playwright script of your own; borrow the setup from `play.mjs`. Open it, cancel it, do it twice, do it while a decision waits, reload halfway.

## 4. Judge

Work through the lists that fit the size:

- **Always:** [references/play-and-feel.md](references/play-and-feel.md): is it clear, well paced and worth playing; does it work on a phone; Manager Mode.
- **Game and Full:** [references/baseball.md](references/baseball.md): rules, numbers and the play-by-play. This is Buck's part: load `bmad-agent-baseball-manager` and give it `log.txt` with its `RL` item (`VR` for a change that tunes realism). Leave its greeting and menu out of the report.
- **3D and Full:** [references/broadcast.md](references/broadcast.md): people, ball, cameras, park, sound, overlay.
- **Always, last:** [references/owner-complaints.md](references/owner-complaints.md): what the owner has already rejected. A complaint that comes back is at least **High**.

Then go through the lists of the people you picked, one at a time.

If `gds-agent-game-designer` is installed, borrow its questions for new features: what should the player feel here, and is the decision interesting? `gds-code-review` is the same review as `bmad-code-review` with game wording, so running both adds nothing.

Now read the diff. Look for what playing cannot show: rare plays the change touches, states you did not reach, and claims in the description that you did not see happen. Go back and play those.

## 5. Report

Sort findings by what a player would notice first.

| Severity     | Meaning                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Blocking** | The game stops, loses progress, or shows an impossible state; a Manager Mode function is lost, hidden or skipped; a result is given away early; the picture changes who wins; the same seed no longer gives the same game without that being intended. |
| **High**     | Anyone watching notices it in the first few innings, or an owner complaint is back.                                                                                                                                                                    |
| **Medium**   | A fan notices within a game or two.                                                                                                                                                                                                                    |
| **Low**      | You had to look for it.                                                                                                                                                                                                                                |

Mark each finding **new** (this change caused it) or **already there** (also on the merge target). Only new ones hold the change up; the others get their own follow-up.

Verdict, one of:

- **Ready**: no new Blocking or High finding.
- **Fix first**: name the findings.
- **Needs the owner's eyes or ears**: nothing is known to be wrong, but only a person can judge it (faces, voices, whether movement feels natural). Name exactly what to look at and where.

```markdown
## Game review

**Verdict:** Fix first (1 High)
**Played:** commit abc1234, size Game. One managed game to the end on a phone, one watched on desktop, seed review-1.
**Reviewers:** Hollis (sim player), Odette (blind fan)

1. **High, new. The pinch hitter list is unreadable.** White text on white. Phone, 9th inning, `12-decision.png`. Expected the names; saw an empty box.

**Good:** what now works better, in a line or two, so that nobody undoes it.
**Not judged:** sound, real phones, frame rate.
```

Give the report to whoever asked. For a pull request it belongs in the description's Testing section, added by the author. Post it as a comment only when asked. After fixes, replay only the findings and whatever the fix touched, and say which commit you replayed.

When the owner reports something new, add it to `references/owner-complaints.md` in the same pull request as its fix.
