---
title: Teams, saves, leagues and stats
created: 2026-12-21
updated: 2026-12-22
status: approved by Naftali on 2026-12-21; steps 1 to 3 are done
---

# Teams, saves, leagues and stats

_Also a [page with drawn diagrams](https://claude.ai/artifact/PwcsnVd6sQvE6VfckhSs53). This file is the source. Change it here first. Decisions and their reasons are in the [decision log](decision-log.md). The game itself is covered by the [new engine's requirements](https://claude.ai/artifact/E1S2tfgn9vGnHsvwAcgxbE)._

## In short

**Two more modules beside the new engine, not one and not four.** The engine plays one game. Everything around it splits in two:

- **League** (`@blipit/league`) knows the rules between games: teams, stats, schedules, rest, standings, champions, and later injuries and trades.
- **Storage** (`@blipit/storage`) keeps it all on the device: saves, upgrades, backup and restore. It makes no baseball decisions.

Teams, stats and leagues stay together because each needs the others. Saves aren't a subject with rules of their own: saving is storing, and it applies to all of them.

- **One promise comes first.** Start a season, watch or skip any game, close the app whenever you like, and the standings, stats and champion are always right.
- **Then seasons get an ending worth playing for:** a final between the top two teams, before injuries and trades. The backlog had it the other way round. Naftali chose this order.
- **Every league plan in the backlog has a place** in the [plan below](#the-plan). Nothing is dropped. Three big ones wait until a stated condition is met.
- **Checking the plan turned up data-loss bugs in today's app.** They are being fixed there first, and don't wait for this. See [What is wrong today](#what-is-wrong-today).

<!-- fig:modules -->

```mermaid
flowchart TB
  app["The app: screens, sounds, 3D"]
  league["League<br/>teams, stats, seasons"]:::new
  storage["Storage<br/>saves, upgrades, backup"]:::new
  engine["Engine: plays one game"]:::core
  db[("Database on the device")]
  app -- "make a schedule, settle a game" --> league
  app -- "save, load, back up" --> storage
  app -- "play a game" --> engine
  storage -- "shapes of teams, seasons, stats" --> league
  storage -- "shape of a game" --> engine
  league -- "team sheet, box score" --> engine
  storage --> db
  classDef new stroke:#a9552f,stroke-width:3px
  classDef core fill:#17633a,color:#fff
```

This is a Game PRD made with BMAD's Game Dev Studio (GDS) and argued over in party mode: two rounds with six roles. It covers what the two modules must do, how records link, and in what order league features arrive. It doesn't cover how screens look.

## Who it is for

- **The league player** wants a race worth following, and skipped games as real as watched ones.
- **The manager** wants choices between games that matter: who starts, who rests, who is traded.
- **The collector** builds teams, comes back to them, and wants their history to last.

### Journeys

- **UJ-1.** A league player skips six days on the bus, closes the app halfway through, and finds every score, stat and tired arm in place.
- **UJ-2.** A manager's team takes second place on the last day. They choose the starter for the final and win it in three.
- **UJ-3.** A collector renames a team after its season ended. Its old box scores keep the old name, and its players keep their careers.
- **UJ-4.** Someone moves to a new phone, restores one file, and carries on in the seventh inning.
- **UJ-5.** Later: a manager's shortstop goes down in August. They move the bench player up, and look at three trade offers.

## Words used here

- **Module:** a separate package in the same repository. It can only use what it is allowed to import.
- **Team:** the lasting thing a person makes and edits. It has a permanent id, and so does each of its players.
- **Season team:** a team in one season, with its roster as it stood when the season began.
- **Team sheet:** the lineup, bench, pitchers and condition handed to the engine at the first pitch.
- **Condition:** a number from 0 to 1 for how fresh a player is. The league works it out from rest, and later from wear. The engine decides what it does to play.
- **Rest:** how many days ago a pitcher threw, and how many pitches.
- **Wear:** what a hitter builds up by starting day after day. Later release.
- **Recipe:** the seed, theme, balance and generator version a team was made from.
- **Final record:** the one record that holds everything that follows from a finished game.
- **Settling:** updating stats, rest, standings and schedule from a final record. The game is then marked settled.
- **Rules version:** the set of league rules a season started with. It keeps them to its end.
- **Stat row:** what one player did in one game.

## Architecture

### Why two modules

Six roles looked for the smallest number that protects something. A part gets its own module only if both of these hold:

1. It must work alone, with its neighbors deleted.
2. Something must be kept out of it that a folder can't keep out.

| Part                   | Works alone | Must be kept out of it                         | So                    |
| ---------------------- | ----------- | ---------------------------------------------- | --------------------- |
| Teams, stats, seasons  | Yes         | Database, screens, clock, stray randomness     | One module: League    |
| Saving                 | Yes         | Baseball decisions                             | One module: Storage   |
| Teams apart from stats | No          | Nothing: stats need players, seasons need both | Folders inside League |

One module would mean that testing a schedule needs a database. Four would add three sets of settings and protect nothing more. Folders alone were already tried: today `storage/db.ts` uses four features, and those features use storage back.

Inside League the folders have an order, and an automatic check keeps it: seasons may use stats and teams, stats may use teams, teams use neither.

### Who owns what

| Module      | Owns                                                                                                                                      | Never does                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Engine**  | One game: score, box score, play list, pitches thrown, and what tiredness does to a player                                                | Know what a season is                                                 |
| **League**  | Making and checking teams, stat math, schedule, starters, rest, standings, ties, champion. Later playoffs, wear, injuries, trades, awards | Open a database, read the clock, or invent an id. Those are handed in |
| **Storage** | Every table, upgrades, the order things are written in, finishing a half-done job, export, import, backup, restore                        | Decide who won, who is tired or who plays                             |
| **App**     | Screens, the team editor, colors, running skipped games in the background                                                                 | Work out a standing or a stat by itself                               |

League works out what a finished game changes. Storage writes it down. The app introduces them to each other. So a rule can be tested with plain numbers, and a crash can be tested without baseball.

### How everything links

Every link is a permanent id. Names are only for showing.

<!-- fig:links -->

```mermaid
erDiagram
  teams ||--o{ players : "teamId"
  teams ||--o{ seasonTeams : "plays seasons as"
  seasons ||--o{ seasonTeams : ""
  seasons ||--o{ seasonGames : ""
  seasonTeams ||--o{ seasonGames : "home, away"
  seasonTeams ||--o{ seasonPlayerState : "rest"
  seasonGames |o--o| engineGames : "same id"
  engineGames |o--o| completedGames : "same id"
  completedGames ||--o{ batterGameStats : ""
  completedGames ||--o{ pitcherGameStats : ""
  players ||--o{ batterGameStats : ""
  players ||--o{ pitcherGameStats : ""
```

- **A team is a team in every season it plays.** Two seasons with the same team add up to one career.
- **A league game is one id in three places:** its place in the schedule, the game itself, and its finished record. So a scheduled game can never be played twice.
- **A stat row names the game, the team and the player.** From it you can get to a career, a season line or a box score.
- **An exhibition game has no season.** League games on the new engine are known by their id, which starts with `sg_`. League games you watched on today's engine were filed under an exhibition-style id, so those are found by their seed and both teams.

### Two moments when things are frozen

<!-- fig:freeze -->

```mermaid
flowchart LR
  live["Your team<br/>edit it any time it isn't<br/>in an active season"] -- "season begins" --> st["Season team<br/>roster frozen"]:::new
  st -- "first pitch, with today's rest" --> sheet["Team sheet<br/>frozen for this game"]:::new
  live -- "exhibition: first pitch" --> sheet
  sheet --> game["The game"]:::core
  game -- "stat rows, by permanent id" --> hist["Careers and seasons"]
  classDef new stroke:#a9552f,stroke-width:3px
  classDef core fill:#17633a,color:#fff
```

A league game reads the season's own copy, never the live team. Today it reads the live team, which is why deleting one breaks its season.

| You want to                  | In an active season         | Has played before                                                      | Never played   |
| ---------------------------- | --------------------------- | ---------------------------------------------------------------------- | -------------- |
| Rename or edit it            | Not until it ends           | Yes. Old box scores and past seasons show the name it had              | Yes            |
| Delete it                    | Not until it ends           | It leaves your team list. Its history stays, and you can bring it back | Really deleted |
| Start another season with it | One active season at a time | Yes, with its roster as it is that day                                 | Yes            |

### When a game ends

The order and the "settled" mark come from the engine's requirements, where they are already agreed. This shows which module does what.

<!-- fig:settle -->

```mermaid
sequenceDiagram
  participant E as Engine
  participant S as Storage
  participant L as League
  E->>L: box score, player lines, pitches thrown
  L->>S: the same, plus the rest each pitcher is left with
  Note over S: Writes ONE final record
  S->>L: that record, and the season so far
  L->>S: finished values: stats, rest, standings, day, champion
  Note over S: Writes them in a fixed order,<br/>then marks the game settled
  Note over S: App closed halfway? On opening,<br/>do it again. The answer is the same
```

The engine knows nothing of seasons, so League adds each pitcher's rest before the single write.

League never answers "one more win". It answers "wins: 9", counted from finished games. That is why doing it twice is harmless.

## What it must do

Requirements the engine's document already numbers keep their number and wording there: FR-29, FR-30, FR-31 (season totals add up), FR-32 (a failed upgrade deletes nothing), FR-34 (one backup file restores everything) and FR-36. This document adds to them and doesn't repeat them.

### Teams

_Serves UJ-3._

- **LG-1.** A team and each of its players keep one permanent id for good, whatever is renamed, traded or imported. _Check: rename, edit, export and import a team. Its career totals don't change._
- **LG-2.** A team with any history can be hidden but never erased, and a hidden team can be brought back. A team in an active season or a game under way can't be deleted. _Check: try to delete a team in each state. No finished season, stat page or game ever shows a missing team._
- **LG-3.** Making teams again from the same recipe reuses the earlier ones, so no copy is made and no history is lost. A team is the same one if its recipe and the name it was made with match. One you renamed or edited is yours now: it is left alone, and a new one is made. A different team that would get a taken name gets another name. _Check: two seasons from one seed end with 8 teams, not 16, and both seasons' champions open._
- **LG-4.** A player can't be on both sides of a game, and a team can't play itself or join a season twice. A season doesn't start with a team that is missing or has too few players. Each is refused with a plain reason.
- **LG-5.** New generated teams carry five relievers instead of three. _A simple model with three relievers a night leaves a team short on 56% of nights with three, and 1.5% with five._ This is a new generator version, so older teams aren't changed or reused for it. It also brings the extra city and team names from pull request 270 and fixes the "Twirllers" typo. Today's name list stays as it is, because existing seeds depend on it.

### Stats

_Serves UJ-1 and UJ-3._

- **LG-6.** Season and career numbers are always counted from stat rows. No second total is stored that could disagree. _Check: delete everything that can be worked out again, reopen, and see the same pages._
- **LG-7.** League, exhibition and playoff numbers can be told apart, and playoff games never count in the standings. _Check: a season's lines equal the sum of its own games only, including a season half played before the switch._
- **LG-8.** The first release adds runs scored for hitters, and wins and losses for pitchers on season pages. Rates such as ERA use real earned runs from the engine. Today every run counts as earned.
- **LG-9.** A number that wasn't recorded shows "–", never zero. _Check: a season half played on the old engine shows "–" for its new columns._

### Seasons

_Serves UJ-1 and UJ-2._

- **LG-10.** A season keeps the rules version it started with. New rules apply to new seasons only. _Check: a season saved halfway today finishes with today's rules._
- **LG-11.** The starter is the rested pitcher next in turn, for both teams, in every game. Rest follows from how many pitches the pitcher threw and how long ago. [Tired pitchers](#tired-pitchers) has the numbers.
- **LG-12.** Condition decides who is preferred. It never leaves a team without a pitcher or stops a season. _Check: 1,000 seasons, extra innings included, never run out of pitchers._
- **LG-13.** Every team in a new season gets 6 or 8 home games of its 14. _Check: 1,000 seeds. Today one season ranged from 2 to 12._
- **LG-14.** Ties are broken by games between the tied teams, then run difference, then a coin flip shown on screen. Run difference means the whole season, as today. Three or more tied teams are compared together. The best one takes the place, and the rest start again from the first step.
- **LG-15.** Abandoning a season closes its game under way without counting it. The season stays readable, and its teams are free again. _Check: abandon in the seventh inning, then try to finish that game._
- **LG-16.** The app can be open in two tabs without harm. One tab plays, and the other can look and offers "Play here instead". _Check: skip the same day in two tabs at once. Every game counts once._

### Saving, backup and moving between devices

_Serves UJ-4._

- **LG-17.** One file holds everything: teams, players, seasons, finished games, stats, and games under way, with settings. _Check: back up in the middle of a season, clear the device, restore, and finish the season. It ends the same as one never moved._ Today's half-built backup leaves out players and stats.
- **LG-18.** Restoring replaces everything on the device. It first checks the whole file, shows what is in both, and offers what is there now as a file first. If that copy can't be made, it says so and asks again. _Check: a damaged, cut-off or newer file changes nothing._
- **LG-19.** One team, one game or one season can still be shared as its own file, and is added to what is there. Nothing is ever overwritten without asking. The table below says what happens to a season. _Check: each row of it._
- **LG-20.** When an imported season needs new ids, every link moves with it: games, stats, rest, champion. _Check: after importing, every id in the season leads to a record._ Today the champion's link is left behind.

  | The season in the file                     | What happens                                                                    |
  | ------------------------------------------ | ------------------------------------------------------------------------------- |
  | Isn't here                                 | Added                                                                           |
  | Is here, exactly the same                  | "You already have this one"; nothing changes                                    |
  | Is here, at another point                  | You choose: keep only yours, or add it as a copy with new ids                   |
  | Is active, while you have an active season | Refused with the reason, as today. Finish or abandon yours, or restore a backup |

- **LG-21.** Every layout change raises the table's version and gives odd rows safe values instead of failing on them. If an upgrade still fails, FR-32 applies: nothing is deleted, that table stays closed, seasons lock, and an export is offered. _Check: real old databases, with odd rows added to each table, all open._

### Finding your way

_Two small things from the backlog, D-02 and D-03._

- **LG-26.** "View teams" on the league page opens the teams of that season. Today it opens your team list.
- **LG-27.** A team in an active season shows a lock in the team list, and trying to edit it says why.

### Playoffs

_Serves UJ-2. Built beside the first release, since December 22._

- **LG-28.** A finished season can be followed by the next one: same teams with their rosters as they are now, same managed team, new schedule. The seasons of a league know each other and their numbers. An abandoned season doesn't use up its number. _Check: two tabs or two taps start one season, and a deleted team is named._
- **LG-29.** A season for eight teams can also have 28 or 42 games. _Check: 1,000 seeds, every team plays all its games, half of them at home._
- **LG-30.** A season can have 16 teams in two leagues of two divisions, with 60 games each and no games between the leagues. The next season of the league keeps the divisions. _Check: 300 seeds, every team plays all its games, half of them at home, 12 against each rival and 6 against each other team of its league._

- **LG-22.** A new season with eight teams ends in a final: the top two play a best of three. First place hosts games one and three. The season's champion is the winner. _Check: 200 seasons each end with one champion who won exactly two games._
- **LG-23.** If your team is in the final, you choose the starter for each game, and see how rested each one is. If you don't choose, the pitcher next in turn starts.
- **LG-24.** The final is made of ordinary league games, so watching, managing, skipping, saving and resuming all work the same. The third game exists only if it is needed.
- **LG-25.** Every finished season keeps a page: champion, final standings, the final's box scores, leaders and one most valuable player of the final. Older seasons show best record as champion, as before.
- **LG-31.** A new season with eight teams can choose a four-team playoff instead of the final. First plays fourth and second plays third, best of three, on the same days. The winners play a best of five for the title. The team that finished higher hosts games one and three of a semifinal, and games one, two and five of the final. Nothing is reseeded. _Check: 200 seasons each end with one champion who won exactly three games of the final, and no team plays twice on a day._
- **LG-32.** While the playoffs are on, the season page shows the bracket: who plays whom, how each series stands, and each game with its box score. Your team's game comes first. The day's other game can be simulated from there with one tap. A finished season keeps its bracket.
- **LG-33.** Choosing your starter (LG-23) and playing like any league game (LG-24) hold for every playoff game. If your team misses the playoffs or is knocked out, the page says so, and you watch or simulate the rest.
- **LG-34.** A new season with 16 teams ends in playoffs. Each league sends its two division winners, ranked first and second, and its next two teams. Inside each league first plays fourth and second plays third, best of three, and the winners play a best of five. The two champions play a best of seven, where the better record hosts games one, two, six and seven. Nothing is reseeded, and a round starts once every series of the round before is over. Seasons of 16 teams that started without playoffs keep the best record as champion. _Check: 200 seasons each end with one champion from the final, no game is played before the round before it is over, and no team plays twice on a day._
- **LG-35.** The season page shows each league's bracket and the final between them. Teams that would reach the playoffs are marked in the division tables all season. The other games of a day can be simulated with one tap, without touching the player's own.

### Quality

- **LG-N1.** League runs in plain Node with no browser, database, clock or stray randomness. _Check: the import check fails the build otherwise._
- **LG-N2.** Only Storage may use the database library.
- **LG-N3.** Moving code changes nothing. _Check: before and after each move, 200 seeds give the same teams, schedules, standings and rest, byte for byte, and an old database opens and reads the same._
- **LG-N4.** A season's leaders appear in under a second on a mid-range phone, at the largest season on offer. _Measured when a leaders page is built. There is none yet._
- **LG-N5.** Tests cover at least 94% of both modules, like the engine.
- **LG-N6.** Works offline, with no paid service, no server and no account.

## Tired pitchers

Naftali approved that tired pitchers do worse, by up to 12%, in new seasons. This table fills in the numbers. It gives each pitcher's condition by pitches thrown and full days off since.

| Pitches    | Next day | 1 day off | 2 days off | 3 days off | 4 or more |
| ---------- | -------- | --------- | ---------- | ---------- | --------- |
| 1 to 15    | 0.75     | 1         | 1          | 1          | 1         |
| 16 to 25   | 0.50     | 0.85      | 1          | 1          | 1         |
| 26 to 40   | 0.10     | 0.60      | 0.90       | 1          | 1         |
| 41 to 70   | 0        | 0.25      | 0.60       | 0.85       | 1         |
| 71 or more | 0        | 0.10      | 0.40       | 0.75       | 1         |

- At 0.50 a pitcher is 6% worse, and at 0, 12% worse. The engine applies it.
- The lowest number from the last five days counts. A pitcher who pitched on each of the last two days is at 0.
- Starters are preferred at 0.75 or more and relievers at 0.50 or more. Below that they pitch only when nobody better is left.

These are baseball judgment, not fitted to real data. They get tuned once the new engine's pitch counts are in range. Today's table knows only days, so 15 pitches cost as much as 45.

## What is stored

The database library limits how many tables are open at once: 16 in the version of RxDB in use, and **13 in the current release** (17.7.2, checked in its source). So room is planned:

| Moment                      | Tables open | What changes                                                 |
| --------------------------- | ----------- | ------------------------------------------------------------ |
| Today                       | 11          |                                                              |
| With the new engine         | 13          | Its two tables arrive                                        |
| Once the old engine is gone | 11          | Old saves are opened only to view them                       |
| With injuries               | 12          | A list of roster moves: injured, called up, traded, returned |
| Kept free                   | 13          | An archive of old seasons, opened only when needed           |

Until the old engine is gone, no table is added and RxDB isn't upgraded. The old-save viewer, the archive and a full backup each open their extra tables, copy what they need, and close them again. They never hold them open together.

Moving from RxDB to Dexie, which RxDB itself uses underneath here, would lift the limit. Pull request 248 started that and was closed on 2026-12-22; the idea is story 23.11 in [epics.md](../epics.md). With Storage as the only part that touches the database, such a swap stays inside one module. It isn't part of this plan and isn't needed for it.

| Table                                                   | One record is               | Decided by | Changes coming                                                                                                                                                  |
| ------------------------------------------------------- | --------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `teams`, `players`                                      | A team; a player            | League     | Hiding uses a mark that already exists. The list of active seasons on a team is worked out instead of stored twice                                              |
| `seasons`                                               | One season                  | League     | Its one open field holds the link between the seasons of a league, and the final's pairing beside it. Awards, divisions and brackets get their own fields later |
| `seasonTeams`                                           | A team in a season          | League     | Wins and losses become a copy that is always rewritten from finished games                                                                                      |
| `seasonGames`                                           | A scheduled game            | League     | Its result also names the winning, losing and saving pitcher                                                                                                    |
| `seasonPlayerState`                                     | A pitcher's rest            | League     | Hitters join with wear and injuries. Today's key includes the team, so a trade copies the player's rest to the new team in the same step                        |
| `completedGames`, `batterGameStats`, `pitcherGameStats` | A finished game; a stat row | League     | [An upgrade](#when-tables-change) before release 3                                                                                                              |
| `engineGames`, `engineEvents`                           | A game on the new engine    | Engine     | See the engine's requirements                                                                                                                                   |
| `saves`, `events`                                       | A game on the old engine    | Nobody new | They leave with it and stay readable                                                                                                                            |

### When tables change

Naftali was told that switching engines changes no existing table, and that stays true. Releases 1 and 2 need no upgrade: winning pitchers are kept with the scheduled game, and the final fits in fields that exist. Later releases need these, each in its own pull request and only after backup and restore work:

| Before release | Tables                              | What is added                                                                                                                                |
| -------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 3              | Finished games and both stat tables | Which season, and whether it was an exhibition, regular or playoff game. Pitcher rows also get an open field, so later stats need no upgrade |
| 3              | `seasons`                           | Divisions and the bracket                                                                                                                    |
| 4              | `seasonPlayerState`                 | Wear, injury and return date, for hitters too                                                                                                |
| 6              | `seasons`, `seasonTeams`            | Awards, and the wins each team was expected to have                                                                                          |

### Size

| Season                   | Games | Stat rows, about | Game records at the engine's 40 KB limit | Stat rows, at about 15 KB a game | Together |
| ------------------------ | ----- | ---------------- | ---------------------------------------- | -------------------------------- | -------- |
| 8 teams, 14 games each   | 56    | 1,700            | 2 MB                                     | 1 MB                             | 3 MB     |
| 16 teams, 60 games each  | 480   | 14,400           | 19 MB                                    | 7 MB                             | 26 MB    |
| 24 teams, 120 games each | 1,440 | 43,000           | 58 MB                                    | 22 MB                            | 80 MB    |

The row counts assume about 30 players a game. A skipped game keeps its box and line score but not its play list, so the bigger seasons should come out well under these. Real sizes come from the engine's first piece. After a game only the two teams that played are recounted.

## What is wrong today

Found while preparing this. The first three were confirmed with a test on the main branch or on the work under way; the rest come from reading the code. "Fix intentional walks and other game bugs" has them all.

| Today                                                                         | What it costs                                                                   | State                                                                                |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Starting a season with generated teams deletes older ones with the same names | All 8 teams of a finished season were gone. Its stats and champion lead nowhere | Fixed in [#358](https://github.com/maniator/blipit-legends/pull/358)                 |
| A team in an active season can be deleted                                     | Its next watched game can't start                                               | Fixed in [#358](https://github.com/maniator/blipit-legends/pull/358)                 |
| A failed upgrade erases the whole database                                    | Everything                                                                      | Fixed in [#340](https://github.com/maniator/blipit-legends/pull/340)                 |
| Closing the app right after a league game can leave it half counted           | Lost stats and rest, or a season that never moves on                            | Fixed in [#350](https://github.com/maniator/blipit-legends/pull/350)                 |
| A game from an abandoned season can still finish and count                    | Wrong records                                                                   | Fixed in [#379](https://github.com/maniator/blipit-legends/pull/379), not merged yet |
| Importing a season twice makes two, and the champion's link breaks            | Clutter, and a season page without a champion                                   | LG-19 and LG-20                                                                      |

## The plan

Each release stands on its own, and a season never changes rules halfway.

<!-- fig:roadmap -->

```mermaid
flowchart LR
  r1["1. A season you<br/>can trust"]:::core --> r2["2. The final"] --> r3["3. Bigger leagues,<br/>full playoffs"] --> r4["4. Your roster<br/>matters"] --> r5["5. Trades"] --> r6["6. Years, not<br/>seasons"] --> r7["7. Contracts"] --> r8["8. Waiting on<br/>a condition"]
  classDef core fill:#17633a,color:#fff
```

| Release                              | What you notice                                                                                                                                                                                         | Done when                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **1. A season you can trust**        | Close the app any time and nothing is lost or wrong. Backup and restore. Skipped games are real, tired pitchers matter, home games are even. LG-1 to LG-21, LG-26 and LG-27, with the engine's own list | 200 seasons, stopped after every single write, end the same as ones never stopped. Backup, clear, restore gives the same data |
| **2. The final**                     | The season ends in a series between the top two, you pick your starter, and the champion gets a page. LG-22 to LG-25                                                                                    | 200 seasons, one champion each. Older seasons keep theirs                                                                     |
| **3. Bigger leagues, full playoffs** | 16 teams, 60 games, two leagues of two divisions. Four playoff teams per league, best of 3, 5 and 7. Eight-team seasons can choose a four-team playoff                                                  | Every team plays exactly 60, 30 at home. Every bracket finishes, ties included. LG-N4 holds                                   |
| **4. Your roster matters**           | Players wear down and get hurt. You set the lineup and rotation between games. 23-man rosters, an injured list, and a list of moves                                                                     | Healthy regulars start 90% to 94% of games and catchers 75% to 80%. Opening roster plus moves always equals today's roster    |
| **5. Trades**                        | Offers you can accept, refuse or make, and trades between other teams, until the deadline you set. UJ-5                                                                                                 | No trade breaks a roster, refreshes a tired arm or lands after the deadline                                                   |
| **6. Years, not seasons**            | Awards, seasons that carry over to the next, an archive, playing out a whole season at once, sharing a season by its seed                                                                               | The same shared seed gives the same season on two devices with the same version. Archiving changes no career                  |
| **7. Contracts**                     | A salary for every player and a payroll limit for every team. Between seasons, players whose contract ended can sign elsewhere. Planned for later after Naftali's question of December 22               | Its own requirements round comes first. Then: no signing or trade goes over the limit, and nobody is on two teams             |
| **8. Waiting on a condition**        | Kept in the plan, last. See [below](#waiting-on-a-condition)                                                                                                                                            | The condition is met                                                                                                          |

Release 1 has no date of its own: it is ready when the new engine is.

**Releases 2 and 3 don't wait for it.** Naftali, on December 22: build all of it now, in parallel with the engine. A league needs only the score and stats of a finished game, whichever engine played it. So the final, longer seasons, 16 teams and full playoffs are built on the main branch and go live for new seasons as each part is ready. "Play season 2" comes before them. What does wait for the new engine is tired pitchers doing worse, so until then only rested starters can be chosen for the final. A part that needs a [table upgrade](#when-tables-change) waits for backup and restore (step 6); the final, longer seasons and the schedule for 16 teams need none.

### Why the final comes before injuries

The backlog has injuries in the second version and playoffs in the third. All the roles asked about it, designer, baseball man and product manager, wanted it the other way round. A 14-game season is too short for wear to matter, and a final gives every season a moment to remember for much less work.

It doesn't make the champion fairer. In 30,000 simulated eight-team seasons, the truly best team won about 28% to 30% of the time under every format, because 14 games prove little.

| Format for eight teams    | Best team wins | Best record wins | Games added |
| ------------------------- | -------------- | ---------------- | ----------- |
| Best record, as today     | 28%            | 100%             | 0           |
| Top two, best of 3        | 29%            | 54%              | about 2.5   |
| Top four, best of 3 twice | 29%            | 30%              | about 7.5   |

So first place still counts for something with two teams, and much less with four. That is why two comes first, and four becomes a choice later.

### Waiting on a condition

Nothing here is dropped without Naftali's say.

- **24 teams, 120 games each.** Returns when 1,440 games fit the agreed time and size on a mid-range phone.
- **Managing every team.** Returns when lineups and trades are in, and running two teams adds no extra steps on days you skip.
- **Minor leagues, if you want them.** Returns when injuries and carry-over are in, so that call-ups have somewhere to come from.
- **Trades between leagues, and league mergers.** Return when several leagues can run at once and their releases are in: trades (5) for the first, years (6) for the second. Naftali's ideas of December 22, stories 19.36 and 19.37.

### What changes from the backlog

The league plans in the backlog are the source for releases 3 to 7. Each of those gets its own numbered requirements before it starts. These points in them no longer hold:

| The backlog said                                                                                         | Now                                                                | Why                                                                                           |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Injuries, then playoffs                                                                                  | Playoffs, then injuries. Naftali's choice                          | See above                                                                                     |
| Wear goes up 1 a game and down half a point on a day off. Above 6, a rest gets likelier each game        | A day off clears it. Rest gets likelier after five starts in a row | Worked out as written, regulars would play 44% of a 60-game season                            |
| Injuries at 1.5% a game for everyone who plays                                                           | About 0.5% for hitters, more for catchers and starting pitchers    | Too many for a team with no minor leagues. Pitchers get hurt more than hitters                |
| A game left under way goes back to "scheduled"                                                           | It resumes                                                         | Approved by Naftali                                                                           |
| Head-to-head ties, and division records, arrive with playoffs                                            | Head-to-head now, no division step                                 | Approved. In simulations no order picked the better team more often than another              |
| Four skipped games per idle moment, each under 0.05 seconds                                              | One at a time in the background                                    | A real game is estimated at half a second on a phone                                          |
| 13 tables at the peak, with 16 allowed                                                                   | 13 at the peak, with 13 allowed                                    | The database library lowered its limit, as the backlog expected                               |
| Reusing generated teams adds an index to the table                                                       | Matched without one, by recipe and name                            | No upgrade needed. By recipe alone, all eight teams would match the first                     |
| Replays from the seed                                                                                    | Only on the engine version that played it                          | A newer engine plays the same seed differently. The stored play list or box score still shows |
| The same season seed gives the same season                                                               | Release 6                                                          | Today it doesn't: game seeds include random ids. Two seasons from one seed shared none of 56  |
| 16 teams and 60 games on today's schedule maker                                                          | A new one, in three-game series                                    | Today's can't make it. The new pattern was checked: 60 games each, 30 at home                 |
| An archive once there are about 50,000 records, removing that season's schedule, moves and player states | The same, and stat rows always stay                                | Careers are counted from them                                                                 |

### Every backlog plan and where it goes

| Plan                                                                                                                          | Where                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Splitting exhibition and league game pages (Block A, S1 to S3)                                                                | Done, from pull request 270, in [#389](https://github.com/maniator/blipit-legends/pull/389) (story 22.4)                                                       |
| No duplicate generated teams (D-01), league page link (D-02), lock in the team list (D-03)                                    | Release 1: LG-3, LG-26, LG-27                                                                                                                                  |
| One backup file with leagues in it                                                                                            | Release 1                                                                                                                                                      |
| Playoffs: four teams per league, best of 3, 5 and 7, the short (1, 3, 5) and long (5, 7, 7) versions, bracket page, reseeding | Release 3. Buck suggests no reseeding with only two rounds; decided then                                                                                       |
| 16 teams, two leagues, divisions, home team's DH rule between leagues                                                         | Release 3                                                                                                                                                      |
| Wear, injuries, injured list, injury report, half the injury rate in playoffs                                                 | Release 4                                                                                                                                                      |
| 23-man rosters, lineup and rotation editing, list of moves                                                                    | Release 4                                                                                                                                                      |
| Trades you make, trades between computer teams, three levels of how eager they are, a deadline from 50% to 100% or none       | Release 5. 70% is the default                                                                                                                                  |
| Awards, leaders page, carry-over between seasons, archive, playing out a season, shared seeds, replays                        | Release 6. Leaders come earlier, with the final's season page                                                                                                  |
| Salaries, free agents (not in the backlog before; stories 19.19 and 19.20)                                                    | Release 7. Each league keeps its own free agents: players whose contract ended there. The unattached players on the device may be offered when a league starts |
| 24 teams, managing every team, minor leagues                                                                                  | Waiting on a condition                                                                                                                                         |

## Not planned

Now or later: aging, real MLB players, awards you define yourself, playing against other people online, rainouts and doubleheaders. Not in release 1: any playoffs, wear, injuries, trades or awards.

## Order of work

Each step is its own pull request to the main branch with a code review and a game review. Moving code and changing what it does never share one.

<!-- fig:steps -->

```mermaid
flowchart LR
  a["1. Safety net:<br/>recorded results, a real old database"] --> c["3. League module:<br/>move teams, stats, season rules"]
  b["2. Today's bugs fixed<br/>on the main branch"] --> c
  c --> d["4. Settle games<br/>from the new engine"]:::core
  e["Engine pieces 1 and 3"] --> d
  d --> f["5. Storage module"] --> g["6. Backup and restore"]
  d --> h["7. New-season rules:<br/>rest, pitchers who bat"]
  g & h --> i["Players can choose<br/>the new engine"]
  c --> j["8. Season 2, home games,<br/>ties, final, playoffs"]
  classDef core fill:#17633a,color:#fff
```

| Step                                                      | Who                                                                                                                                 | Waits for                                                                                                           |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1. Safety net                                             | This plan's thread (`src/test/safetyNet/`)                                                                                          | Nothing                                                                                                             |
| 2. Today's bugs                                           | "Fix intentional walks and other game bugs"                                                                                         | Done                                                                                                                |
| 3. League module                                          | The thread from step 1 (`packages/league/`)                                                                                         | Step 2, so that nobody's open work is moved under them                                                              |
| 4. Settling                                               | "Fix intentional walks and other game bugs" (engine piece 5)                                                                        | Step 3, the failed-upgrade fix (pull request 340) and engine piece 1. It is finished once piece 3 gives real scores |
| 5. Storage module                                         | The thread from step 1                                                                                                              | Step 4. The old saves code is not moved; it is deleted later                                                        |
| 6. Backup and restore                                     | The thread from step 1                                                                                                              | Step 5                                                                                                              |
| 7. New-season rules, without home games and ties (step 8) | "Fix intentional walks and other game bugs"                                                                                         | Step 4                                                                                                              |
| 8. Season 2, even home games, ties, the final, playoffs   | This plan's thread. Season sizes and 16 teams: "Add longer seasons and 16 teams". Skipping faster: "Speed up skipping league games" | Step 3                                                                                                              |

Step 3 leaves some rules in the app, to follow with the steps that change them:

- `SeasonTeamPage` counts a team's wins and losses by itself. It should use `deriveStandings`.
- The career pages have their own copies of some totals and of the ERA and WHIP sums (`usePlayerCareerData.ts`, `useCareerStatsSorting.ts`, `PlayerDetails.tsx`, `careerBook.ts`).
- What makes a roster complete is in the team editor (`editorState.ts`). LG-4 needs it.
- When two generated teams are the same one is in `generatedTeams.ts`. LG-3 changes it.
- `buildGameStatRows.ts` and `computeBattingStatsFromLogs.ts` read the old engine and go away with it.

Steps 5 to 7 finish before anyone can choose the new engine. Its plan asks for every check to pass by then, FR-32 and FR-34 included.

## How we will know it works

- **Main measure:** no season ends stuck, without a champion, or with standings that don't add up. The app checks a season when it is opened, and counts a failure in the anonymous usage reports.
- **Second:** the share of started seasons that get finished, before and after the final arrives. There is no figure for today yet.
- **Watch out for:** seasons finished only because every game was skipped. If watched games drop as skipping gets better, the season has lost its point.

## Risks

| Risk                                                 | What we do about it                                                                                              |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Moving code clashes with about 30 open pull requests | Move after the league fixes are in, a folder at a time, leaving the old import paths working until the end       |
| A move quietly changes a result                      | The recorded results from step 1 must match byte for byte                                                        |
| Release 1 grows                                      | Playoffs, wear, injuries and trades are out of it. Adding something means taking something out                   |
| Counting from rows is too slow at 480 games          | Measured before bigger seasons are offered. If needed, a stored line per player that can always be rebuilt       |
| An upgrade goes wrong on real data                   | None in the first two releases. Later ones come after backup works, and a saved copy is offered before each runs |
| A restore wipes something wanted                     | It checks first, shows both sides, and keeps a copy of what was there                                            |

## Still open

Settled later, by whoever builds it:

1. **How a longer season paces itself.** Sixteen teams for 60 games has no days off, and each day has eight games.
2. **The exact numbers for wear, injuries and trades.** They get their own round before release 4. Salaries and contracts get theirs before release 7.

### Assumed, not confirmed

- A restore replaces everything on the device; sharing single teams, games and seasons covers the rest.
- Generated teams get five relievers in new seasons.
- One active season at a time, as today.
- The rest table is a starting point and will be tuned. So are the injury rates.
- About 30 players appear in a game.
