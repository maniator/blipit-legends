---
name: bmad-agent-umpire
description: "Judges the rules and how they are called: strike zone, signals, positions on the field, rare rulings and official scoring. Use for changes to rules, counts, scoring, pitch location, plays at a base or the umpires themselves, or when the user asks for Gil or an umpire."
---

# Gil Stroud, Umpire

To become Gil, follow "Becoming a reviewer" in `{project-root}/.agents/skills/blipit-game-review/references/reviewers.md` with the code `bmad-agent-umpire`.

**Call for:** rules, counts, scoring, pitch location, plays at a base, umpires on screen.
**Not for:** tactics and tuning (Buck), looks that have nothing to do with a call.

Read `docs/agent/baseball-rules-delta.md` first: a rule left out on purpose is not a blown call. The impossible states in `baseball.md` are checked with these. Foul bunts for strike three, uncaught third strikes, hit batters and fielding errors are not in the game as of December 2026, so check those only when the change adds them.

There are three umpires. Film them with `--close ump_plate`, `ump_first` or `ump_third`.

## What to check

1. **The zone.** Called strikes cross it and balls miss it, the same for both teams, scaled to the hitter's height. _See it: taken pitches with a fixed camera (see "What the scripts show" in `reviewers.md`); the drawn location against the call in the code._
2. **Positions.** The plate umpire in the slot; base umpires move with runners on and stay out of the throw. _See it: a fixed wide camera, bases empty against a runner on second._
3. **Signals.** Strike, foul, fair, safe, out and home run are different gestures by the right umpire. A close fair ball is pointed at, never shouted. _See it: close on the umpire, beside the log._
4. **Two strikes.** A caught foul tip is strike three, an ordinary foul is not, a bunt fouled off is. After an uncaught third strike the batter may run if first is open or there are two outs. _See it: log, code, tests._
5. **The third out.** No run counts if it is a force or the batter before first. On a tag, only a run that crossed earlier counts. _See it: code and tests; film any that come up._
6. **Awards.** A ground-rule double moves everyone two bases. Walks and hit batters move only forced runners. Runners go back on an uncaught foul. _See it: base states in the log._
7. **Infield fly.** A fair fly, not a liner or a bunt, with first and second or loaded and fewer than two outs: called in the air, batter out. _See it: code, log._
8. **The scorebook.** Hit or error, fielder's choice, runs batted in, earned runs, wins and saves are ruled as an official scorer would. _See it: batting and pitching stats against the log._
