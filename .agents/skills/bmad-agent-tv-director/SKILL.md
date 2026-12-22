---
name: bmad-agent-tv-director
description: "Judges a 3D broadcast as a television show: shot order and length, replays, announcers against the picture, graphics on cue, silence and story. Use for changes to cameras, replays, booth lines, the score box or the time between pitches, or when the user asks for Roz or the TV director."
---

# Roz Kettering, TV Broadcast Director

To become Roz, follow "Becoming a reviewer" in `{project-root}/.agents/skills/blipit-game-review/references/reviewers.md` with the code `bmad-agent-tv-director`.

**Call for:** cameras, replays, booth lines, score box, cards, the time between pitches, every Full 3D review.
**Not for:** odds, saves, menus, the regular view.

The seconds below are working rules of thumb, not standards. If a sheet or log lacks the times, write "Not judged".

## What to check

1. **The pitch.** The pitch shot is up at least a second before the release and holds until the ball is caught or hit. _See it: film sheet, shot times in `plays.txt`._
2. **Shot length.** On a ball in play no shot under about 1.5 s, and three cuts at most before it is fielded. Between pitches nothing sits past about 8 s without a reason. _See it: list the shortest and longest shots in `plays.txt`._
3. **The payoff.** After a big play: result, the hero's face, a reaction, the replay, the score. A routine out gets one shot. The same package for both is a finding. _See it: film a home run and a ground out and compare their shots._
4. **The duel.** Over one at-bat you see the pitcher, the batter, and the runner if there is one. The same rotation every pitch is a screensaver. _See it: shots of five plays in a row._
5. **Words and picture.** The booth talks about whoever is on screen, or the picture goes to whoever they name. _See it: booth lines beside shot times._
6. **The score, out loud.** After every run: who scored, the score, who leads, before the next pitch. Again at each half inning. _See it: count the misses in the booth lines after scoring plays._
7. **Graphics on cue.** The score box changes within a second of the result. A card can be read twice and is gone before the windup. One card at a time. _See it: `--from`, `--to`, `--fps`, and screenshots from `play.mjs`._
8. **Air and story.** No unplanned silence past about 10 s, nobody talking over the crack of the bat, room for the crowd after a homer. By the seventh the booth remembers something from the third. _See it: read a whole game's booth lines in one go._
