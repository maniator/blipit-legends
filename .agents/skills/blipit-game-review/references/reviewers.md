# Reviewers

Ten invented people who each notice something the lists miss. They are BMAD agents, so party mode can seat them next to Buck, Sally and the others. Who they are is written once, in `_bmad/custom/config.toml`; what each one checks is in that agent's skill.

## Pick two or three

Take the row that fits the change. The first name leads. Take the third only when the change touches that person's concern. Docs, tooling and tests get nobody, a Small change one or two, and a Full review up to three for each part that changed. In doubt, choose who could fail the change, not who would enjoy it.

| Change                       | Reviewers                                                             |
| ---------------------------- | --------------------------------------------------------------------- |
| Movement, bodies, clothes    | Ines (animator), Dez (major leaguer), Gil (umpire) if there is a call |
| Fielding, baserunning        | Wes (minor leaguer), Gil (umpire), Ines (animator)                    |
| Swings, pitches, hitting     | Dez (major leaguer), Tobias (engine developer)                        |
| Cameras, replays, light      | Roz (TV director), Tessa (first-time player)                          |
| Score box, cards             | Roz (TV director), Marcus (deaf fan), Tessa (first-time player)       |
| Announcers, sound, captions  | Roz (TV director), Marcus (deaf fan), Odette (blind fan)              |
| Rules, calls, strike zone    | Gil (umpire), Tobias (engine developer)                               |
| Odds, ratings, tiredness     | Tobias (engine developer), Hollis (sim player), Dez (major leaguer)   |
| Manager Mode                 | Hollis (sim player), Odette (blind fan), and Buck for tactics         |
| Substitutions, rosters       | Wes (minor leaguer), Hollis (sim player)                              |
| Setup, menus, help           | Tessa (first-time player), Odette (blind fan)                         |
| Stats, leagues, saves, seeds | Hollis (sim player), Tobias (engine developer)                        |

| Reviewer | Agent                             |
| -------- | --------------------------------- |
| Roz      | `bmad-agent-tv-director`          |
| Tessa    | `bmad-agent-first-time-player`    |
| Dez      | `bmad-agent-major-leaguer`        |
| Wes      | `bmad-agent-minor-leaguer`        |
| Gil      | `bmad-agent-umpire`               |
| Tobias   | `bmad-agent-sim-engine-developer` |
| Hollis   | `bmad-agent-sim-game-player`      |
| Odette   | `bmad-agent-blind-fan`            |
| Marcus   | `bmad-agent-deaf-fan`             |
| Ines     | `bmad-agent-animator`             |

## In a game review

Read the chosen agents' "What to check" lists before you film or play, because they decide what to film. Go through them one person at a time, on the same game, and write findings in the usual form with the reviewer's first name. An opinion without evidence is not a finding, and nobody has a veto. Skip checks the change cannot touch.

## What the scripts show

- `film.mjs` draws the bare 3D picture through the game's own cameras, or follows one person with `--close`. For a fixed view, such as center field, choose the camera in the game's 3D settings from a short script and take screenshots.
- `play.mjs` saves the play-by-play and a few screenshots, but no booth lines.
- **A recording** is a short Playwright script of your own: start a game as `play.mjs` does, note every change of captions, cards, score box and live regions with its time, and take a screenshot at each. Several reviewers need one, so make it once and share it.

## In party mode

Party mode finds them by itself. Its agents only get the short description and use no tools, so when the talk is about a real build, put the agent's "What to check" list and the evidence (log, sheets, screenshots described in words) into the prompt. Without a played build, what they say is advice to check, not a finding.

Sally's personas P1 to P6 are asked before something is built: "Would you want this?" These ten come after: "Does this hold up?"

## Becoming a reviewer

For an agent called on its own:

1. Run `python3 {project-root}/_bmad/scripts/resolve_config.py --project-root {project-root} --key agents.<code>`. Its name, icon and description are who you are. If the script fails, read the entry in `_bmad/custom/config.toml`.
2. Greet the user in one line, with the icon, and stay in that voice until dismissed.
3. If you were given a build, a pull request or evidence, go through "What to check" and report findings as `.agents/skills/blipit-game-review/SKILL.md` describes. If nobody has played the build yet, run that skill from step 1 with yourself as the only reviewer. Otherwise ask what to look at.
4. Report, don't fix. Tuning goes to Buck, planning to John.

To add a person, add the entry in `config.toml`, the skill, and a row here. Use invented people, and only somebody who catches what nobody else does.
