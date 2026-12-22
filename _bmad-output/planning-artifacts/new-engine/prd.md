---
title: Blipit's new game engine
created: 2026-12-21
updated: 2026-12-21
status: approved to build 2026-12-21; kept up to date as decisions land
---

# Blipit's new game engine

_Also a [page with drawn diagrams](https://claude.ai/artifact/E1S2tfgn9vGnHsvwAcgxbE). This file is the source. Change it here first. Decisions and their reasons are in the [decision log](decision-log.md)._

## In short

**A new engine in which players decide and move, and the result follows from what they did.** Today the game rolls a result and the screen makes up a story to match. In the new one the ball goes somewhere, a fielder tries to reach it, a runner tries to beat the throw, and a referee rules on it. The 3D view shows that same play.

- **Your game screens stay as they are.** Classic and 3D keep their look, and Manager Mode keeps every button. A few small things are added elsewhere: a backup button, a viewer for old saves, and a line for a title won by coin flip. Only what runs underneath changes.
- **It is built beside today's engine.** Regular games and the 3D Beta carry on until the new engine passes every check in [Switching over](#switching-over).
- **Finished games, career stats and seasons stay.** Unfinished games can be finished on the engine that started them until the old engine is removed. That happens as soon as the new one passes every check.
- **Leagues become real.** Skipped games are played, not made up, and closing the app never loses a result. See [Data](#data) and [Leagues](#leagues).
- **Playing it yourself is not in version 1,** but every player has a seat that a person could take later. A scripted stand-in person proves that in tests.
- **Six pieces of work,** listed at the [end](#who-builds-what). The first one goes alone, because the others build on it.

<!-- fig:field -->

```mermaid
flowchart LR
  ball(["Ball hit to left center"]) --> cf["Center field:<br/>dive, or play the bounce?"]
  ball --> lf["Left field:<br/>back him up"]
  ball --> ss["Shortstop:<br/>go out as the relay"]
  ball --> tb["Third base:<br/>cover the bag"]
  ball --> run["Runner: stop at second,<br/>or go for third?"]
  ball --> bat["Batter: run hard,<br/>look for second"]
  cf & lf & ss & tb & run & bat --> ref{{"Referee: what happened?"}}
```

This is a Game PRD made with BMAD's Game Dev Studio (GDS) and argued over in party mode: two rounds with six roles on the engine, and two more on data, leagues and events. It covers what the engine must do and how its parts fit together. It does not cover how any screen looks.

## Why replace it

These come from reading and measuring today's game on the main branch.

| What happens today                                                                    | Why                                                                           |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Computer batters swung at 35% of the 3-0 pitches they were told to take               | An order and the pitch after it read different copies of the game             |
| A false "Walk-off!" in about a third of 1,000 test games                              | The game-over message is decided apart from the play                          |
| Runners stay put on an ordinary groundout                                             | One roll says "out"; nobody runs or throws                                    |
| Skipped league games are random scores from 0 to 9                                    | The engine can't play without the screen                                      |
| 3D has to guess who ran where                                                         | The engine doesn't report what happened                                       |
| About 65% of strikeouts are called third strikes; in the majors it is about a quarter | Every count uses the same odds, so two-strike batters let hittable pitches go |

Speed isn't the reason. A pitch takes about 0.02 thousandths of a second to work out on our test machine. The trouble is that turn order, rules, computer manager and records are tangled together with the screen. Some of these bugs are already being fixed in today's engine, and those fixes carry over as tests.

## Who it is for

- **The watcher** leaves a game running and wants it to look and feel like real baseball on TV.
- **The manager** makes calls and wants them obeyed, and wants the outcome to be a consequence of the call.
- **The league player** skips days and needs skipped games to be as real as watched ones.
- **The future player** wants to swing, pitch, field and run themselves. Not served in version 1, but designed for.

### Journeys

- **UJ-1.** A watcher starts a game, sees a slow left fielder dive and miss, and can tell why the double happened.
- **UJ-2.** A manager is asked about a steal at 74%, sends the runner, and watches a real race to second.
- **UJ-3.** A manager looks away for ten seconds. The prompt runs out, nobody steals, and the game goes on.
- **UJ-4.** A league player skips a day and finds real box scores, tired pitchers and standings that add up.
- **UJ-5.** Someone closes the app in the middle of a prompt and comes back to the same prompt.
- **UJ-6.** Later: a person takes the shortstop's seat for one play and hands it back.

## Words used here

- **Seat:** the place where decisions for one manager or one player are made.
- **Brain:** the computer's way of filling a player's seat.
- **Question:** something a seat is asked, such as "steal?" or "where do you run?"
- **Order:** something a manager does without being asked, such as a substitution.
- **Referee:** the part that knows the rules and alone decides what happened.
- **Live ball:** the time from the pitcher's delivery until the play is over.
- **Event:** one recorded fact, such as "caught by the center fielder at 4.1 seconds".
- **Track:** where everyone and the ball were during a play, for the 3D view.
- **Book:** the box score, play list and decision log, built only from events.

## Architecture

### The engine knows nothing about screens

<!-- fig:context -->

```mermaid
flowchart TB
  subgraph app["The app you have today"]
    classic["Classic screens"]
    three["3D Broadcast"]
    clock["Game clock:<br/>speed, pause, countdown"]
    day["League day:<br/>skipped games"]
    view["Screen view:<br/>read-only, never saved"]:::new
    tracks["Play tracks:<br/>who was where, when"]:::new
    records["Records:<br/>saves, stats, season"]:::new
  end
  engine["The new engine<br/>no screens, no clock, no network"]:::core
  olds[("Old saves, untouched")]
  news[("New saves")]:::new
  clock -- "move on, answers, orders" --> engine
  day -- "whole games" --> engine
  engine -- "state of the game" --> view --> classic
  engine -- "events and tracks" --> tracks --> three
  engine -- "events" --> records --> news
  olds -- "finish on the old engine" --> old["Old engine, until removed"]
  classDef new stroke:#a9552f,stroke-width:3px
  classDef core fill:#17633a,color:#fff
```

There is one way in and one way out. The app asks the engine to move on and passes along answers and orders. The engine returns the new state of the game and the events that happened. It has no screen code, no clock and no network. That is what lets the same engine run a watched game, a skipped league game and a test.

Two separate connections take today's app to the new engine:

- **The screen view** gives today's screens the same fields they read now. It is read-only and is never saved.
- **Records** (saves, career stats, season results) read the new game directly. If they went through the screen view, they would store a dressed-up old save that resumes a different game.

So the promise is "no visible screen changes". Some code behind the screens does change: saving, stats, season results and the game start.

### Inside the engine

<!-- fig:modules -->

```mermaid
flowchart TB
  game["Game: the one way in"]:::core --> book["Book: box score, plays, decisions, from events only"]
  book --> steps["Steps of a pitch: what happens when, when to ask"]
  steps --> brains["Brains: what each player tries to do"]
  steps --> referee["Referee: what the rules say happened"]
  brains --> physics["Physics: flight, running, reach, gloves, throws"]
  referee --> physics
  physics --> people["People and parks: ratings, hands, height, weather"]
  physics --> dice["Dice, math and shared words: same on every browser"]
  classDef core fill:#17633a,color:#fff
```

A part may only use the parts below it, and an automatic check enforces that. Brains and the referee never use each other. A brain asks to dive; physics and the referee decide whether the glove got there.

### Where it lives

The engine is its own package in the same repository: `packages/engine`, named `@blipit/engine`. The app imports it like any library. [Turborepo](https://turborepo.com) (free, MIT license) runs each package's checks and skips the ones nothing touched. The screens stay where they are for now, because about 30 open pull requests would clash if they moved. They become a package of their own once those are in.

**The engine is the gameplay, and nothing else.** Teams, stats and leagues go in a second package beside it, with its own requirements, written in the thread "Plan the teams, stats and leagues module".

| Part                  | Owns                                                                                                                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Engine**            | One game. It takes two team sheets, frozen at the first pitch, with a number for how rested each player is. It returns the score, box score, play list and pitches thrown. The box score is here because hits, errors and earned runs depend on the play |
| **Teams and leagues** | Everything between games: making teams, schedule, rotation, rest, season and career totals, standings, champion. Later injuries, trades, playoffs and awards. It uses the engine's types; the engine never uses it                                       |
| **App**               | Screens and the database                                                                                                                                                                                                                                 |

### One pitch, step by step

<!-- fig:pitch -->

```mermaid
flowchart LR
  a["1. Between pitches:<br/>substitutions, manager questions"] --> b["2. Set:<br/>fielders, leads, choice of pitch"] --> c
  subgraph live["Live ball: one clock, 50 steps a second"]
    c["3. Delivery:<br/>runners may go"] --> d["4. Flight:<br/>swing or take"] --> e["5. Plate:<br/>contact, miss, take, umpire's call"] --> f["6. Live play:<br/>fielding, running, throws, tags"]
  end
  f -- "play over" --> g["7. Dead ball:<br/>outs, runs, bases"]
  e -- "ball held, nobody running" --> g
  g --> h["8. Book:<br/>box score and log"] -- "next pitch" --> a
```

The ball is live from the delivery, not from the bat. That gives steals, wild pitches and dropped third strikes a place to happen, and it was the biggest flaw party mode found in the first plan. The game can be saved at any step.

When nobody runs and the catcher holds the ball, the live part ends at once. Watched and skipped games use that same rule, so they give the same results and skipped games stay quick.

### Who decides

<!-- fig:seat -->

```mermaid
flowchart LR
  q["Question to one seat:<br/>run, hold or go back?"] --> who
  subgraph who["Who answers, first match wins"]
    p1["1. A person in the seat (later)"] -.-> p2["2. The manager's order"] -.-> p3["3. The player's own brain"]
  end
  who -- "answer" --> ref{{"Referee: legal right now?"}}
  ref -- "yes" --> phys["Physics tries it, and may still fail"] --> log["Decision log: who, what, why, chance"]
  ref -- "no, with a reason" --> log
```

| Situation                              | What silence means                                                                                                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A manager prompt runs out              | No order. On a team you manage, nobody steals or bunts without your yes. Players make every other choice under your team strategy. The computer manager never steps in |
| A team nobody manages                  | The computer manager answers at once                                                                                                                                   |
| Later: a person at bat                 | No swing is a take                                                                                                                                                     |
| Later: a person on a fielder or runner | The computer keeps the body moving and makes routine plays, but never dives, steals or takes an extra base for them                                                    |
| Later: a person leaves                 | The computer takes the whole seat from the same spot and speed, and the handover is recorded                                                                           |

The last three are a starting point to try out when playing it yourself is built. The architect would rather have silent players stand still. The seat supports either.

### A steal, from question to call

<!-- fig:steal -->

```mermaid
sequenceDiagram
  participant M as Manager
  participant P as Prompt and countdown
  participant E as Engine
  participant V as 3D and Classic
  Note over E: Runs the race 256 times with spare dice: 74% safe
  E->>P: "steal second? 74%"
  P->>M: prompt and chime
  alt Manager says steal
    M->>P: Steal
    P->>E: answer: go
    Note over E: Legal? Logged. Then one live race
    E->>V: track, and "safe at 3.42 s"
    E->>V: score, log and bases
  else Ten seconds run out
    P->>E: answer: no order (timeout)
    Note over E: The runner stays put, the pitch goes on
  end
```

The percentage shown is a forecast of the race the runner will run, from an average throw against an average jump. It uses no dice and only what the manager could know, so it can't peek at the result. A test runs thousands of real races against it.

### Randomness

Each draw is looked up from the seed, the pitch, its purpose and the player it is for. There is no single stream that every part shares. In tests, adding a feature this way left 500 of 500 games unchanged; with one shared stream it was 0 of 500. Browsers can differ in the last digit of functions such as sine, so the engine carries its own versions, and tests compare Chrome, Firefox and Safari's engine.

### Passing events around the app

<!-- fig:events -->

```mermaid
flowchart LR
  engine["Engine:<br/>an ordered list of events"]:::core -- "first, directly" --> rec["Records:<br/>save, stats, season"]
  engine --> hap(("Happened")):::new
  hap --> an["Analytics"]
  hap --> play["Playback:<br/>Classic or 3D"]
  play -- "as you see it" --> sho(("Shown")):::new
  sho --> snd["Sound"]
  sho --> ann["Announcers"]
  sho --> scr["Score and prompts"]
  classDef new stroke:#a9552f,stroke-width:3px
  classDef core fill:#17633a,color:#fff
```

**Inside the engine there is no event emitter.** Each step returns its events as a plain ordered list. That is what lets saves, tests and skipped games be exact: nothing depends on who happens to be listening or in what order.

**Around the engine there is one.** It is [Nano Events](https://github.com/ai/nanoevents), a tiny free library (MIT license, version 10.0.0 of July 2026), inside a small wrapper of our own. The library stops at the first listener that fails, so the wrapper catches and logs each failure and the rest carry on. It adds a few hundred bytes and doesn't depend on the database. We tested it against Mitt, whose last release was in 2023, and RxJS, which the app already carries for its database.

- **Records come first and don't listen.** They get the list directly and first. Answers and final results are saved before they show. If the device is full, the game goes on. A listener that is missing or broken can't lose a result.
- **Two moments, one channel each.** _Happened_ goes out when the engine has decided. _Shown_ goes out as the picture reaches that moment, such as the ball hitting the glove. Sound, announcers, the score and the next prompt follow _shown_, so nothing gives the play away. Classic sends _shown_ too, and so does the game itself if 3D fails. Analytics follows _happened_.
- **Listeners only listen.** They can't answer a question, change a game or send events of their own. One that fails is logged and the others carry on.
- **Arriving late is fine.** A screen that opens mid-game reads the current game and its book, and isn't sent old events.
- **Skipped games send nothing.** Their finished record is saved directly.

### Saves

New games go into new collections, and today's save collection isn't touched. The saved game is what gets restored. Recorded answers are for tests and bug reports only, because replaying them on a newer engine could give another game. [Data](#data) has the detail.

<!-- fig:saves -->

```mermaid
flowchart LR
  subgraph today["Today, unchanged"]
    os[("saves")] ~~~ oe[("events")]
    done[("Finished games and stats:<br/>shared by both engines")]
  end
  subgraph new["New engine"]
    g[("engineGames: setup, game now,<br/>current half inning, book")]:::new
    e[("engineEvents:<br/>one record per half inning")]:::new
  end
  g -- "between halves" --> e
  g -- "game over" --> done
  mem["Play tracks for 3D:<br/>in memory, never saved"]
  classDef new stroke:#a9552f,stroke-width:3px
```

## What it must do

### Playing baseball

The referee owns the rules. _Serves UJ-1 and UJ-4._

- **FR-1.** The engine plays complete games by the rules, extra innings and walk-offs included. _Check: 10,000 games between computer teams finish with no impossible state._
- **FR-2.** The referee handles forces and tags, time plays, tag-ups, infield flies, dropped third strikes, wild pitches, passed balls, hit batters, ground-rule doubles, walk-off scoring and the runner on second in extra innings. Our rules document lists several of these as not modeled, and is updated with them. _Check: a written scene for each rule._
- **FR-3.** Every live ball ends. A runner caught between bases gets a simple rundown: one chase and at most one throw. _Check: no play in 10,000 games reaches the time limit unresolved._
- **FR-4.** Runners move on groundouts, and double plays, relays and plays at the plate happen through throws. _Check: a runner on third scores on an ordinary grounder in some games and is thrown out in others._
- **FR-5.** The scorer decides hit, error, fielder's choice, sacrifice, earned run and run batted in from the play, and never changes the play.

### Pitching, hitting and calls

_Serves UJ-1._

- **FR-6.** Every pitch has a type, speed and location, chosen first. The batter then swings or takes from what they could see and the count. _Check: swing rates in and out of the zone match the majors at each count, and each of the five strategies is checked by itself._
- **FR-7.** Contact comes from the timing and aim of the swing. Ratings widen or narrow the margin. Nothing decides "hit" or "out" before the ball is fielded. _Check: sweeping timing from early to late moves the ball from pull to opposite field._
- **FR-8.** Umpires call each taken pitch and sometimes miss. Misses sit near the edges of the zone. Each umpire has their own rate. _Check: 5% to 9% of taken pitches by umpire, about 7% overall, like the majors. Naftali's first guess was 1% to 7%._
- **FR-9.** The true location, the call and whether it was wrong are all recorded, and there is a pause where a call could be reviewed.

### Players who decide

_Serves UJ-1 and UJ-6._

- **FR-10.** Pitcher, catcher, each fielder, the batter and each runner decide for themselves and move at their own speed. A runner on base chooses a lead, steals, goes first to third, tags up, holds or retreats. On a team you manage, a steal needs your yes.
- **FR-11.** Speed, power, contact, control, stamina, handedness and fielding change what a player does and how well. Height, reach and stride do too, once each player has a stored height. That is a separate change to team data, planned after the 3D Beta; piece 3 leaves the place for it. _Check: for each rating, 1,000 identical plays with only that rating changed move the result the right way._
- **FR-12.** Fielders dive, bobble, misthrow and use a relay man on deep hits.
- **FR-13.** A brain sees only what that player could see. _Check: changing hidden facts never changes the choice, 10,000 out of 10,000._
- **FR-14.** Choices that aren't routine (a dive, an extra base, a throw home, a steal) are recorded with a reason, a chance and the alternative.
- **FR-15.** Any seat can be filled by the computer, a manager's order or a person, and can change hands during a play. A question can take one answer or a steady stream, such as running direction. _Check: a scripted person bats, pitches, fields and runs through full games with no change to the engine._

### Manager Mode

_Serves UJ-2, UJ-3 and UJ-5._ The list has 42 items, taken from today's code, and is [below](#manager-mode-checklist). Losing any of them blocks the switch.

- **FR-16.** Every prompt, option, setting, notification, substitution rule and log on that list works on the new engine. Each is marked "same" or "fixed on purpose". _Check: every item passes, including any added before the switch. Item 11 passes by showing it never comes up._
- **FR-17.** An order reaches the next moment it can legally apply, or is refused with a reason. _Check: no lost order in 10,000 scripted games; a batter told to take never swings._
- **FR-18.** Each prompt appears once, waits, and survives closing the app.
- **FR-19.** The chance shown is honest. _Check: steals are grouped in 5-point bands with at least 5,000 in each, and each band succeeds within 2 points of its average forecast._
- **FR-20.** Every decision is logged once with who made it: person, computer, or nobody in time. A choice that carries out a manager's order counts as the person's.
- **FR-37.** The computer manager rolls no dice. The same situation always gets the same decision, whatever the seed. Two things may make managers differ: their settings (steal threshold, how soon they change pitchers, and later a manager style) and the situation itself. _Check: at every pitch of 12 games, the seed and the pitch number are swapped for others and every decision stays the same. This passes now._

What stays random is the baseball, and it always comes from the game's seed: the pitch a pitcher picks and how well they hit the spot, a batter's guess, the bounce of a ball, a missed call. If pitchers or batters went by rules alone, every at-bat between the same two players would go the same way. Today's computer manager rolls dice in one place, when it changes pitchers: a tiring pitcher comes out 40% of the time and a tired one 60% or more. That goes.

### Screens and 3D

_Serves UJ-1._

- **FR-21.** Today's screens show one finished pitch at a time, with the same fields, wording and order of messages, apart from approved corrections. _Check: every screen test passes on the new engine. Tests that load an old save get a twin that loads a new game, and each twin confirms which engine ran._
- **FR-22.** 3D gets each play's track and exact moments for catches, throws and tags, and guesses nothing. _Check: no difference between events and picture over 200 games; turning 3D off changes no result._
- **FR-23.** Things today's screens have no place for, such as errors, have an agreed way to appear, so an error never shows up as a hit.

### Saves, stats and leagues

_Serves UJ-4 and UJ-5._

- **FR-24.** A game can be saved and resumed at any step, league games included. _Check: 1,000 of 1,000 continue exactly as if never closed._
- **FR-25.** The same teams, settings, seed and engine version, with the same answers, orders and changes at the same moments, give the same game at every speed, in Classic, in 3D and with no screen. _Check: 2,000 of 2,000._
- **FR-26.** Each game record names the engine version that made it, and each stat record names which of the two engines did. Finished games are never recalculated.
- **FR-27.** Skipped league games are played by this engine and leave the same kind of box score, stats and pitcher tiredness as a watched game.
- **FR-28.** Box score and career totals can be rebuilt from the events and match in every game, checked before the events are deleted.

FR-29 to FR-36 are under [Leagues](#leagues). Teams, seasons and storage have [their own requirements](https://claude.ai/artifact/PwcsnVd6sQvE6VfckhSs53) ([pull request 341](https://github.com/maniator/blipit-legends/pull/341), not yet reviewed), which deliver FR-31, FR-32 and FR-34.

### Speed and quality

- **NFR-1.** A play is worked out in under 16 thousandths of a second on a mid-range phone.
- **NFR-2.** Skipping a league day of 4 games takes under 3 seconds on that phone, and a whole 56-game season under 40, without freezing the page. _Estimated from the prototype: about half a second a game. Not yet measured on a phone._
- **NFR-3.** Works offline, adds no paid service, and the part of a save needed to resume stays under 25 KB, against 10 to 23 KB today.
- **NFR-4.** Tests cover at least 94% of the engine.

## Data

Everything is stored on the player's own device, in the browser's database (IndexedDB, through a library called RxDB). There is no server and no account. Game data never leaves the device; anonymous usage counts do. RxDB calls each kind of record a collection, and the free version allows 16. Today uses 11 and the new engine adds 2.

### What is stored, and how it links

<!-- fig:data -->

```mermaid
erDiagram
  teams ||--o{ players : "teamId"
  teams ||--o{ seasonTeams : "customTeamId"
  teams ||--o{ saves : "home, away"
  saves ||--o{ events : "saveId"
  seasons ||--o{ seasonTeams : "seasonId"
  seasons ||--o{ seasonGames : "seasonId"
  seasonTeams ||--o{ seasonGames : "home, away"
  seasonTeams ||--o{ seasonPlayerState : "seasonTeamId"
  players ||--o{ seasonPlayerState : "playerId"
  seasonGames |o--o| engineGames : "same id"
  engineGames ||--o{ engineEvents : "gameId"
  engineGames |o--o| completedGames : "same id"
  completedGames ||--o{ batterGameStats : "gameId"
  completedGames ||--o{ pitcherGameStats : "gameId"
  players ||--o{ batterGameStats : "playerId"
  players ||--o{ pitcherGameStats : "playerId"
```

Arrows mean "holds the id of". The two orange boxes are new. **No existing collection changes its layout**, so the switch runs no upgrade on anything you have. Finished games and player rows from the new engine carry version number 2 in a field they already have. A few extras with no column of their own, such as a pitcher's hit batters, live in the game's book.

| Collection          | One record is                                                                | Key                                                                                          | Indexed by                       | With the new engine                                                     |
| ------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| `teams`             | A team: name, city, colors, seasons it is in                                 | `ct_…`                                                                                       | updated, lowercase name          | Stays                                                                   |
| `players`           | A player: ratings, hand, position, number                                    | `p_…`                                                                                        | team                             | Stays                                                                   |
| `saves`             | A saved game on today's engine, with a full copy of its state                | `save_…`                                                                                     | updated                          | Goes with today's engine; what's there stays readable                   |
| `events`            | One action in such a save                                                    | save + number                                                                                | save; save + number              | The same                                                                |
| `completedGames`    | A finished game: teams, score, innings, seed                                 | game id (for a league game, always the scheduled game's id; today only for skipped ones)     | date; home + date; away + date   | Stays, written by both engines                                          |
| `batterGameStats`   | One batter in one game                                                       | game + team + player                                                                         | game; player + date; team + date | Stays                                                                   |
| `pitcherGameStats`  | One pitcher in one game                                                      | game + team + player                                                                         | game; player + date; team + date | Stays                                                                   |
| `seasons`           | A season: status, seed, leagues, current day, champion                       | `s_…`                                                                                        | status; created                  | Stays                                                                   |
| `seasonTeams`       | A team in a season: roster frozen at the start, wins, losses, run difference | `st_…`                                                                                       | season; league; team             | Stays; the totals are recounted from finished games instead of added up |
| `seasonGames`       | One scheduled game: day, teams, seed, status, result                         | `sg_…`                                                                                       | season; day; status              | Stays; the result holds more                                            |
| `seasonPlayerState` | One pitcher's rest in a season                                               | season + team + player                                                                       | season; season team              | Stays                                                                   |
| **`engineGames`**   | One game on the new engine, from first pitch to final                        | game id, which for a league game is the scheduled game's id, so a fixture can never have two | status; updated; season game     | **New**                                                                 |
| **`engineEvents`**  | The events of one half inning                                                | game + half inning                                                                           | game                             | **New**                                                                 |

Settings such as speed, volume and Manager Mode stay in the browser's simpler storage (`localStorage`), as now.

### What one new game record holds

| Field                                     | What it is                                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `id`, `seasonGameId`, `status`, `updated` | Which game, which scheduled game if any, whether it is live, final or settled, and when it last changed                 |
| `format`                                  | Layout number of this record                                                                                            |
| `body`                                    | Everything below. Its layout can grow without a database upgrade                                                        |
| · `engine`                                | Engine version that made it                                                                                             |
| · `setup`                                 | Both teams as they were at the first pitch, rules and seed. Never changes, so editing a team later can't alter the game |
| · `snapshot`                              | Where the game stands, an open prompt included. Removed at the end                                                      |
| · `current`                               | Events and answers of the half inning being played                                                                      |
| · `book`                                  | Box score, line score, play list, decision log. Updated each half inning                                                |
| · `after`                                 | For a league game: pitches thrown and the exact rest each pitcher is left with                                          |
| · `app`                                   | What only the app knows: the name in the list of saves, the manager's settings, and the game as the screens showed it   |

### When it is saved

A game is written when a prompt opens, when you answer it **before the result shows**, after every pitch (at most once a second at fast speeds), and when the app goes to the background. Saving the answer first means closing the app can't be used to try a decision again. Today a game is written at its start, at each half inning, at its end and when you leave the page inside the app. League games aren't saved at all on the main branch: close the app in the seventh and it starts over. A fix on the way covers that for today's engine.

Each pitch is one write to one record, so a save is either complete or didn't happen. The browser can't write to two collections as one step. So the finished half inning's events move to `engineEvents` only between halves. If that is cut short, a page of history can go missing, but never the game.

In a desktop browser, writing a record of this size took 11 thousandths of a second, and 36 with the processor slowed four times. Not yet timed on a phone.

### Upgrades, and what happens if one fails

**Today a failed upgrade erases everything.** If a layout changed without an upgrade step, or the step breaks, the app deletes the whole database, teams, stats and seasons included, and starts empty. We confirmed it with a test. Changing one internal label does the same on purpose. **This goes away before the new collections ship.**

- Every collection opens by itself. If one can't open, the rest of the app works, it says so, and nothing is deleted. Seasons are locked until it opens, so results can't split.
- A game record is upgraded when it is opened, by a small tested function per step. It is written back only once the upgraded copy has been checked.
- If a record can't be upgraded it stays as it was, with "can't open this game" and an export button.
- A game from a newer version of the app is left alone, with a request to update.

### Size

Measured over 300 full games in piece 1, and the live record again over 120 in piece 2, where at-bats take more pitches. Every one stayed inside the limits.

|                                   | Size                                                                                     | Limit                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Live game record, all in          | 35 to 90 KB at its largest, usually 53, and 16 to 19 KB more for what the screens showed | 120 KB                                                |
| of which the snapshot             | 2 KB                                                                                     | 25 KB                                                 |
| Book of a finished game           | 16 to 35 KB, usually 22                                                                  | 40 KB                                                 |
| Batter and pitcher rows, per game | About 15 KB (worked out, not measured)                                                   | None                                                  |
| Events of one game                | 170 to 425 KB, usually 250                                                               | 500 KB, deleted once the game is finished and settled |
| A 56-game season                  | About 3 MB at those limits                                                               | None                                                  |
| A skipped game                    | 24 to 42 KB, usually 29: teams, box and line score, no play list                         | 50 KB, so 1,440 games take about 42 MB                |

Saved games stay limited to three, counting both engines together. Today a fourth deletes the oldest; [pull request 320](https://github.com/maniator/blipit-legends/pull/320) adds a warning first, and that stays. Importing can go past three today and will follow the same rule. A league game in progress never counts. A game on the new engine has one save, which is always where the game stands. "Save current game" stores it at once and adds no second one, unlike today.

If the device is full, the game goes on, the last good save is kept, and one message says it isn't being saved. The app also asks the browser to keep its data, because [Safari may clear sites that haven't been used for a while](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Playing one game in two tabs is refused: the second tab shows it as open elsewhere.

### Export and import

|                          | Today                                                                                         | After                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| One saved game           | Yes. Won't open unless both teams are on the device                                           | Carries its own teams, so it opens anywhere. Old files can be continued while today's engine exists; after that they are view only |
| Teams and players        | Yes                                                                                           | Same                                                                                                                               |
| Finished games and stats | Only from the Saves window during a game, and the teams must be there first                   | Same, with the new game records                                                                                                    |
| Everything in one file   | Half built and not reachable from any screen. It leaves out players, finished games and stats | **New: one backup file** with every collection. The whole file is checked before anything is written                               |

## Leagues

Season code stays: teams, schedule, standings and pages. What changes is how one game is played and how its result is written down.

### A season from start to finish

<!-- fig:season -->

```mermaid
flowchart LR
  c["Create:<br/>8 teams, rosters locked"] --> s["Schedule:<br/>14 days, 56 games, a seed each"] --> d{"Your team's<br/>game today?"}
  d -- "no" --> k["Skipped game,<br/>really played"]:::new
  d -- "yes" --> w["Watch, manage<br/>or auto-simulate"]
  k & w --> t["Settle:<br/>stats, rest, standings, day"]:::new
  t -- "more games" --> d
  t -- "none left" --> ch["Champion:<br/>best record"]
  classDef new stroke:#a9552f,stroke-width:3px
```

| Step                  | How it works                                                                                                                                                                              | With the new engine                                                                                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Create**            | Pick your teams, have them made for you, or mix. Eight teams in one league. Rosters are copied and locked. One active season at a time; you can abandon it                                | Stays                                                                                                                                                                                                |
| **Schedule**          | Everyone plays everyone in a two-game series: 14 days, 56 games. A coin flip per series decides home and away, so a team can get 4 home games or 10. Each game gets its own seed up front | New seasons give every team 6 or 8 home games                                                                                                                                                        |
| **Advance**           | "Simulate" plays every game before your team's next one. With no team of your own, it plays one day                                                                                       | Stays, one game at a time in the background                                                                                                                                                          |
| **Starting pitcher**  | Always the first one listed in games you watch or manage                                                                                                                                  | The rested starter next in turn, for both teams                                                                                                                                                      |
| **Play**              | Watch or manage. Quitting a loss erases it                                                                                                                                                | Resumes where it stood. **A game that has begun can't be restarted.** The one exception is a game begun on the old engine when that is removed                                                       |
| **Auto-simulate**     | A random score from 0 to 9 for each team, nine innings, nobody's stats                                                                                                                    | **A real game** with box score and stats. For a game already begun, the computer manages on from the current score, after asking you                                                                 |
| **Designated hitter** | The setting does nothing; every game has one                                                                                                                                              | New seasons follow it. With it off, the pitcher bats, and bats badly. Seasons under way keep the DH                                                                                                  |
| **Standings**         | Worked out from finished games: win percentage, then run difference, then a random team number                                                                                            | New seasons: win percentage, games between the tied teams, run difference, then a coin flip shown on screen                                                                                          |
| **Pitcher rest**      | Starters recover over four days, relievers over three. Counted only for skipped games, and it never reaches the game                                                                      | Counted for **every** game and every pitcher who appeared. It decides who is preferred but never leaves a team without a pitcher. Pitch counts are stored, so 15 pitches can later cost less than 45 |
| **Tired pitchers**    | No effect                                                                                                                                                                                 | New seasons: up to 12% worse, as the league plan already says                                                                                                                                        |
| **Champion**          | Best record after the last day                                                                                                                                                            | Stays                                                                                                                                                                                                |

"New seasons" is a promise the league code already makes: each season keeps the rules version it started with, so nothing shifts halfway. In a season under way at the switch, results already on the board stand, random ones included, and the remaining games are really played.

### One league day, and closing the app in the middle

<!-- fig:leagueday -->

```mermaid
flowchart TB
  p["Play the game<br/>closed here: resume, or replay from its seed"] --> f["Write ONE final record<br/>everything that follows from the game is in it"]:::core
  f --> st["1. Player stats and career history"] --> r["2. Pitcher rest and team totals"] --> g["3. Schedule, day, champion"] --> ok["4. Mark it settled"]:::core --> n["Next game may start"]
  open["App opens"] --> q{"A final record<br/>not settled?"}
  q -- "yes: do 1 to 4 again, harmless" --> st
  q -- "no" --> n
  classDef core fill:#17633a,color:#fff
```

A finished game is written once, as one record that holds everything that follows from it. Only then are the others updated, always in the same order: player stats, career history, pitcher rest, team totals, the schedule, the day, the champion, and last the "settled" mark. Each is a finished answer ("rest: 0 days") or is worked out again from all finished games, never a change ("one more win"). So doing it twice is harmless.

No league game starts and no day advances while an earlier game is unsettled.

| App closes                                        | What happens next time                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| During a skipped game                             | It is played again from its seed, with the same result                                                       |
| During a game you are playing                     | It resumes where you were, open prompt included. The clean-up that resets stuck games today never touches it |
| After a game ended, before everything was updated | The app finishes the job before any league page or game opens                                                |
| Between two games                                 | The day carries on with the next one                                                                         |

Today that third moment does harm. Pitcher rest and career history for the game are lost. If it was the day's last game, the season day never moves again, and a season with no team of your own can't go on. We confirmed this with a test.

### Found while reading the league code

1. **A season can end early**, with other teams' last games unplayed and possibly the wrong champion. Fixed in pull request 320.
2. **A season can stay open with no champion** if you watch its last game. Also fixed there.
3. **Games you watch or manage don't tire pitchers.** Only skipped ones do.
4. **The season day can get stuck**, as above.
5. **Quitting a game you're losing erases it.**

"Fix intentional walks and other game bugs" owns today's league code and has agreed to this split: the season code stays, and only the part that plays one game is swapped. Each of these becomes a test for the new engine.

### What data and leagues must do

- **FR-29.** Closing the app during a league day loses and repeats nothing. _Check: stop the app after every single write in a full day, reopen, and finish. Scores, standings, stats, rest and day match an uninterrupted run every time._
- **FR-30.** Every season finishes with one champion. _Check: 200 seasons mixing watched, managed and skipped games, with random closes. All 56 games are played each time._
- **FR-31.** Season totals add up. _Check: in 100 seasons, wins and losses both equal 56, runs scored equal runs allowed, and player totals equal the sum of their box scores._
- **FR-32.** A failed upgrade deletes nothing. _Check: break each collection's upgrade in turn. Every record is still there, the app opens, names the problem and offers an export._
- **FR-33.** A full device never stops a game or harms the last good save. _Check: refuse writes at every save point. The game finishes, one message appears, and the earlier save opens._
- **FR-34.** One backup file restores everything. _Check: export, clear the device, import. Every collection matches and a live game continues identically. A damaged or newer file changes nothing. An import cut short leaves the old data or the new, never a mix._
- **FR-35.** Old saves stay readable after the old engine is gone. _Check: with its code removed, real old saves all list, show teams, score, inning and play list, and export. None is changed or deleted._

- **FR-36.** Leaving a league game and coming back continues it exactly where it was. _Check: leave by the back button, by another page, by closing the tab and by a crash, each in the middle of a play, with a prompt open, between innings and in extra innings. Come back from the season page, the schedule and the home page. The same score, count, runners, pitcher, prompt and play list are there, and the finished game matches one never left._

### Not built, now or in version 1

Every league plan in the backlog was checked against this design, and none is blocked.

- **Playoffs.** The champion is the best record. The league plan has brackets in a later version. Nothing here blocks them: games always have a winner, and a playoff game is an ordinary scheduled game.
- Longer seasons, more or fewer than eight teams, divisions.
- Choosing your own starting pitcher for a league game. It needs a new control on screen.
- Injuries, trades, awards and season archives. They need up to two more collections, which makes 15 of the 16. The current RxDB release allows only 13, though. So once the old engine is gone, its two collections are opened only to view old saves, and everything fits in 13. Until then RxDB isn't upgraded.

## How real it must be

Compared with the 2026 major league season, all 2,429 games, worked out from [Retrosheet's game logs](https://www.retrosheet.org/gamelogs/index.html) (`gl2026.zip`, read 2026-12-22). The information used here was obtained free of charge from and is copyrighted by Retrosheet, www.retrosheet.org.

| Per team, per game            | Majors | Accept       |
| ----------------------------- | ------ | ------------ |
| Runs                          | 4.48   | 4.2 to 4.8   |
| Batting average               | .244   | .236 to .252 |
| On-base percentage            | .318   | .310 to .326 |
| Slugging percentage           | .401   | .385 to .420 |
| Average on balls in play      | .290   | .282 to .300 |
| Strikeouts, share of batters  | 22.1%  | 21 to 23.5%  |
| Walks, share of batters       | 8.9%   | 8.2 to 9.5%  |
| Hit batters, share of batters | 1.15%  | 0.8 to 1.5%  |
| Singles                       | 5.37   | 5.0 to 5.9   |
| Doubles                       | 1.54   | 1.4 to 1.9   |
| Triples                       | 0.14   | 0.08 to 0.22 |
| Home runs                     | 1.15   | 1.05 to 1.25 |
| Errors                        | 0.51   | 0.42 to 0.60 |
| Double plays                  | 0.75   | 0.65 to 0.85 |
| Steals tried                  | 0.88   | 0.7 to 1.05  |
| Steals safe                   | 77%    | 74 to 80%    |
| Left on base                  | 6.88   | 6.4 to 7.3   |
| Pitchers used                 | 4.28   | 3.7 to 4.9   |
| Shutouts, share of games      | 12.4%  | 10 to 15%    |
| Won by one run                | 27.5%  | 25 to 33.5%  |
| Won by five or more           | 28.6%  | 20 to 31%    |
| Extra innings                 | 8.6%   | 7 to 13%     |

And pitch by pitch, from Statcast's 2026 numbers. They come from search results, not yet from their [source page](https://baseballsavant.mlb.com/league):

| Over all pitches                      | Majors   | Accept        |
| ------------------------------------- | -------- | ------------- |
| Four-seam fastballs, speed            | 94.7 mph | 93.9 to 95.5  |
| Speed off the bat, bunts left out     | 88.6 mph | 87 to 90      |
| Grounders, share of balls in play     | 44.2%    | 42.5 to 47.5% |
| Four-seam fastballs, share of pitches | 30.4%    | 27 to 35%     |
| Sinkers                               | 16.6%    | 13 to 20%     |
| Cutters                               | 7.8%     | 6 to 10%      |
| Sliders, sweepers and curveballs      | 30.9%    | 28 to 34%     |
| Changeups and splitters               | 14.3%    | 11 to 17%     |

The three about close games are wider than they should be, because games here are still a little too close. They are to be tightened when that is solved.

`majors.ts` in `packages/engine/src/testing` holds this table, and two tests fail when a number leaves its range: `majors.test.ts` beside it for average and made-up teams, and `engineAdapter/majors.test.ts` in the app for teams from the league generator. They play a few games on every change, with room for luck. **Every change to the engine that can move a number is measured in full before it is merged**, with `ENGINE_GAMES=1500`, which prints the table.

Three more, which box scores don't have. They come from search results, not yet from their [source page](https://www.baseball-reference.com/leagues/majors/2026-pitches-batting.shtml), and `pitching.test.ts` checks them:

| Per batter                             | Majors        | Accept     |
| -------------------------------------- | ------------- | ---------- |
| Strikeouts looking                     | 23.5%         | 21 to 27%  |
| Called strikes, share of pitches taken | about a third | 30 to 35%  |
| Pitches per batter                     | 3.88          | 3.8 to 4.0 |

**Not to chase:** league averages at the cost of differences between players, a cleverer computer manager, more prompts per game, or raw speed.

## What is in version 1

**In:** everything above.

**If time allows:** throws to first to keep runners close, without the pickoff itself.

**Not in version 1:**

- Swinging, pitching, fielding or running yourself. The seats are there; the controls are not.
- New manager decisions or any redesign of a screen.
- Ball and strike challenges. They come much later, once the new engine is settled, and removing the old engine doesn't wait for them. If they reach today's engine before the switch, they count as part of Manager Mode and move into version 1.
- Pickoffs, long rundowns, balks, stealing home, interference.
- Injuries, trades, multiplayer.

## Switching over

<!-- fig:rollout -->

```mermaid
flowchart LR
  a["Hidden:<br/>tests and previews"] -- "Manager Mode complete" --> b["Opt-in:<br/>players can choose it"] -- "realistic, fast,<br/>you've watched 3" --> c["Default:<br/>all new games use it"] -- "every check passed" --> d["Only engine:<br/>old one removed"]
  c -. "go back, until the old one is removed" .-> a
```

| Step               | What has to be true                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hidden to opt-in   | Every Manager Mode item passes, and so does every check in FR-1 to FR-37, on test games                                                                                                                                                                                                                                                                                                                  |
| Opt-in to default  | Every realism range is met. 50 full browser games finish on phone, tablet and desktop sizes. NFR-1 and NFR-2 are met on a real phone. You watch three full games and nothing breaks the TV illusion, and you say yes to the switch. Going back has been rehearsed                                                                                                                                        |
| Old engine removed | You say yes to removing it, a separate yes from the switch. It can be straight after it becomes the default. Every check above has passed, so has every line under [Fixes that must carry over](#fixes-that-must-carry-over) except challenges, no bug that loses data or a manager function is open, and the backup file and the viewer for old saves are live. No waiting period, since this is a beta |

**Going back** is possible until the old engine is removed, and means new exhibition games start on it again. A season begun on the new engine stays on it. After that, problems are fixed forward. We never go back by putting an older version of the app online, because it may not open a newer database.

**Merging a piece is not switching.** Each piece merges once its reviews and checks pass. Making the new engine the default, and removing the old one, each need your own yes.

**While both exist, nothing is built twice.** Fixes already written finish in today's game, really played skipped league games ([379](https://github.com/maniator/blipit-legends/pull/379)) among them. New gameplay work goes only into the new engine. After that, today's engine gets fixes only for crashes, lost data and wrong scores, and each one joins the list below.

### Fixes that must carry over

Every line needs a passing test on the new engine before the old one can be removed. "Passes" means that test exists and passes today. The piece numbers are those under [Who builds what](#who-builds-what).

| From                                                                           | What must stay fixed                                                                                                                                                                                                                                                                                                       | Test                                                                                                                                                                                                                                                            | Piece           | Now                                                                                                                                                |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [320](https://github.com/maniator/blipit-legends/pull/320)                     | 1. The fielding manager is asked about an intentional walk, never the batting one                                                                                                                                                                                                                                          | Every walk question goes to the fielding side                                                                                                                                                                                                                   | 1               | Passes                                                                                                                                             |
| 320                                                                            | 2. Team strategy changes swings and misses                                                                                                                                                                                                                                                                                 | Contact strikes out less than Balanced, Power more; Patient walks more, Aggressive less; no strategy wins more than 54%. The check on every change plays 30 games and catches only a runaway strategy; the full one, 4,000 a strategy, runs with `ENGINE_GAMES` | 2               | Passes                                                                                                                                             |
| 320                                                                            | 3. Watching the last game of an unmanaged season names a champion                                                                                                                                                                                                                                                          | FR-30                                                                                                                                                                                                                                                           | 5               | Passes: `finishNewEngineGame.test.ts`                                                                                                              |
| 320                                                                            | 4. A managed season can't end with games unplayed                                                                                                                                                                                                                                                                          | FR-30                                                                                                                                                                                                                                                           | 5               | To do                                                                                                                                              |
| 320                                                                            | 5. Changing a pitcher's position changes the role                                                                                                                                                                                                                                                                          | Existing team editor test still passes, and the new role reaches the team sheet                                                                                                                                                                                 | 5               | To do                                                                                                                                              |
| 320                                                                            | 6. A fourth save never silently deletes the oldest                                                                                                                                                                                                                                                                         | The same browser test, on new saves                                                                                                                                                                                                                             | 5               | Passes: `engineSaves.test.ts`, for three saves on both engines together; in the app, the same notice as today                                      |
| 320                                                                            | 7. "Abandon season" can be reached                                                                                                                                                                                                                                                                                         | Existing browser test                                                                                                                                                                                                                                           | 5               | Passes: `league-qa-followup.spec.ts` in the `new-engine` project                                                                                   |
| 320                                                                            | 8. The seed shows during a game and on each save                                                                                                                                                                                                                                                                           | Existing screen tests, on new games                                                                                                                                                                                                                             | 4               | Passes                                                                                                                                             |
| 320                                                                            | 9. Occupied bases are colored, empty ones white                                                                                                                                                                                                                                                                            | Existing screen test, on new games                                                                                                                                                                                                                              | 4               | Passes                                                                                                                                             |
| 320                                                                            | 10. No "Walk-off!" when the home team already led                                                                                                                                                                                                                                                                          | The bottom of the ninth is skipped when the home team leads (passes); the message test on new games                                                                                                                                                             | 1, 4            | Passes                                                                                                                                             |
| 320                                                                            | 11. Loading a save never records it as a league result                                                                                                                                                                                                                                                                     | A finished game settles only the fixture with its own id                                                                                                                                                                                                        | 5               | Passes: a league game is stored under its fixture's id, and a save of one is never made (`new-engine.spec.ts`)                                     |
| 320                                                                            | 12. Generated relievers stay relievers                                                                                                                                                                                                                                                                                     | Only relievers can be brought in, by a pitching change or a swap (passes); editor test                                                                                                                                                                          | 1, 5            | Half                                                                                                                                               |
| [330](https://github.com/maniator/blipit-legends/pull/330)                     | About a quarter of strikeouts are looking, with strikeouts and walks in range                                                                                                                                                                                                                                              | The strikeout, looking and walk rows of [How real it must be](#how-real-it-must-be)                                                                                                                                                                             | 2               | Passes                                                                                                                                             |
| 330                                                                            | "Protect" on 0-2 cuts misses, not only swings more                                                                                                                                                                                                                                                                         | Strikeouts from 0-2 drop at least 5 points with Protect                                                                                                                                                                                                         | 2               | Passes                                                                                                                                             |
| 330                                                                            | A batter told to take on 3-0 takes                                                                                                                                                                                                                                                                                         | Never swings after a take, over many seeds                                                                                                                                                                                                                      | 1               | Passes                                                                                                                                             |
| [312](https://github.com/maniator/blipit-legends/pull/312)                     | Every pitch has a real place that agrees with the call, unless the umpire missed it                                                                                                                                                                                                                                        | Every called strike outside the zone, or ball inside it, is marked as missed                                                                                                                                                                                    | 2               | Passes                                                                                                                                             |
| 312                                                                            | Places look like pitching: chases off the edge, waste pitches on 0-2, two-strike calls near the edges, each pitch following from the last                                                                                                                                                                                  | Order between counts, and shares for 0-0, 0-2 and 3-0; the other shares are our own estimate                                                                                                                                                                    | 2               | Passes                                                                                                                                             |
| [331](https://github.com/maniator/blipit-legends/pull/331)                     | Balls in play match its tuning, per team per game: runs 4.2 to 4.8, singles 5.0 to 5.9, doubles 1.4 to 1.9, triples 0.08 to 0.22, home runs 1.05 to 1.25, average on balls in play .282 to .300, errors 0.42 to 0.60, double plays 0.65 to 0.85, reached on error 0.20 to 0.36, infield hits 0.5 to 1.05, dives 0.8 to 1.8 | Its rate test, run on the new engine over 1,000 games. Where the table above is tighter, that one counts                                                                                                                                                        | 3               | Passes at 1,000 games, run by hand on 2026-12-22 (`rates.test.ts`), on the swings of piece 2. The automatic checks play 60 games with wider ranges |
| 331                                                                            | A better fielding rating helps: fielders at 100 win about 58% against the same team at 60, and at 0 about 41%                                                                                                                                                                                                              | The same comparison, within 3 points                                                                                                                                                                                                                            | 3               | Passes at 1,000 games each, run by hand on 2026-12-22                                                                                              |
| 331                                                                            | Errors, earned runs, runs batted in on groundouts and reaching on an error are scored right                                                                                                                                                                                                                                | The scorer's scenes (errors, unearned runs and sacrifices pass) and its whole-game checks                                                                                                                                                                       | 1, 3            | Passes                                                                                                                                             |
| 331                                                                            | Wind, temperature and the shift change where balls go and who gets them                                                                                                                                                                                                                                                    | One scene each                                                                                                                                                                                                                                                  | 3               | Passes in `fielding.test.ts`                                                                                                                       |
| 331                                                                            | The errors column and the weather line show                                                                                                                                                                                                                                                                                | Errors on the screens match the box score over whole games, and the announced weather is what the engine is given (`wholeGames.test.ts`, `teams.test.ts`)                                                                                                       | 4               | Passes: the wind and heat move the ball from piece 3 on                                                                                            |
| [350](https://github.com/maniator/blipit-legends/pull/350), which replaced 336 | A reload or an early save never ends at "Unknown Team"                                                                                                                                                                                                                                                                     | A game saved before its first pitch opens; `stuck-game.spec.ts` on new games                                                                                                                                                                                    | 1, 5            | Passes                                                                                                                                             |
| 350                                                                            | A league game goes on with the same seed and season link after a reload                                                                                                                                                                                                                                                    | FR-36                                                                                                                                                                                                                                                           | 5               | Passes: `league-game-page.spec.ts` and `useNewGameKeeper.test.tsx`                                                                                 |
| 350                                                                            | A game reloaded before its first save starts again with the same seed and teams, and never restarts over saved progress or a finished game                                                                                                                                                                                 | Its tests (`stuck-game.spec.ts`, `GameInner`, `saveStore`, `useRxdbGameSync`) on new games                                                                                                                                                                      | 5               | Passes: it goes on from the pitch it was on instead (`stuck-game.spec.ts`, `useNewGameKeeper.test.tsx`)                                            |
| [401](https://github.com/maniator/blipit-legends/pull/401)                     | Every league game you leave is kept, one entry each, and a save of one goes on in its season, or says that it is a copy                                                                                                                                                                                                    | FR-36; leave two league games halfway and go on with both                                                                                                                                                                                                       | 5               | Passes: `league-game-page.spec.ts`. No save of a league game is made, because the game itself is kept                                              |
| [417](https://github.com/maniator/blipit-legends/pull/417)                     | A reload, also for a new version of the app, comes back to the same pitch, with an open decision still open and an answered one still answered                                                                                                                                                                             | `reload-game.spec.ts` and `useNewGameKeeper.test.tsx` on new games                                                                                                                                                                                              | 5               | Passes                                                                                                                                             |
| [358](https://github.com/maniator/blipit-legends/pull/358)                     | A team that a season or stats need is never deleted or replaced                                                                                                                                                                                                                                                            | `keep-teams.spec.ts`, also with new records                                                                                                                                                                                                                     | 5               | To do                                                                                                                                              |
| Skipped league games (branch `claude/skipped-league-games`)                    | A skipped game's box score adds up to its result, and its stats count once even if it is interrupted or played twice                                                                                                                                                                                                       | Box scores add up (passes); the `skippedGames` test on new games                                                                                                                                                                                                | 1, 5            | Passes: `skippedGames.test.tsx` and `gameBreakdown.test.ts`                                                                                        |
| Skipped league games (branch `claude/skipped-league-games`)                    | Skipped games tire pitchers and move the rotation on, and don't disturb a game on screen                                                                                                                                                                                                                                   | `skippedGames` test on new games                                                                                                                                                                                                                                | 5               | Passes: `skippedGames.test.tsx` and `headless.test.ts`                                                                                             |
| Skipped league games (branch `claude/skipped-league-games`)                    | Two tabs can't play the same season at once, and a deleted team in an old season forfeits 9-0                                                                                                                                                                                                                              | `seasonOverlap` and `skippedGames` tests on new games                                                                                                                                                                                                           | 5               | Half: the code is shared and `seasonOverlap.test.ts` passed with the switch on, but it runs on today's engine                                      |
| [340](https://github.com/maniator/blipit-legends/pull/340)                     | A failed upgrade deletes nothing                                                                                                                                                                                                                                                                                           | FR-32                                                                                                                                                                                                                                                           | 5               | To do                                                                                                                                              |
| [300](https://github.com/maniator/blipit-legends/pull/300)                     | A pinch runner takes the base, and an open steal question is asked again with their chance                                                                                                                                                                                                                                 | A scene with a pinch runner while the question is open (passes); its screen test on new games                                                                                                                                                                   | 1, 4            | Passes                                                                                                                                             |
| 315 (its game review)                                                          | The computer sends a pinch hitter only for a clearly better matchup. Today it takes the best bench bat without comparing it with the batter it replaces, so it can send four in a row, some of them worse                                                                                                                  | Every pinch hitter over 25 games is clearly better against that pitcher                                                                                                                                                                                         | 1               | Passes                                                                                                                                             |
| 315 (its game review)                                                          | Pitches that batters let go are called strikes about a third of the time. In today's game it is 52% over 500 games                                                                                                                                                                                                         | The called strikes row of [How real it must be](#how-real-it-must-be)                                                                                                                                                                                           | 2               | Passes                                                                                                                                             |
| [313](https://github.com/maniator/blipit-legends/pull/313) (paused)            | Challenges: two each, kept when won, only on calls that look close                                                                                                                                                                                                                                                         | Its tests, on new games                                                                                                                                                                                                                                         | After version 1 | To do                                                                                                                                              |
| [315](https://github.com/maniator/blipit-legends/pull/315)                     | The seed picks the umpires, and each has their own miss rate and zone                                                                                                                                                                                                                                                      | Miss rate by umpire within 1 point over 10,000 games                                                                                                                                                                                                            | 2, 4            | Passes                                                                                                                                             |
| [330](https://github.com/maniator/blipit-legends/pull/330)                     | Ordinary teams play like the majors, not only the two teams in the test file. Two stock teams, Lakewood and Riverside, walk 4.2% to 4.7% of the time and strike out 27% to 29%, because ratings are counted from 60 but were tuned on teams at 25 to 50                                                                    | Strikeouts and walks in range for starter, generated and strong teams, each by itself                                                                                                                                                                           | 2               | Passes                                                                                                                                             |
| Editor rule, chosen by Naftali 2026-12-21                                      | Hitters' fielding counts in the stat cap: 2 points use 1 of the 180. Pitchers are free, and players keep the glove they started with                                                                                                                                                                                       | The team editor's own test. Nothing in the engine changes                                                                                                                                                                                                       | 5               | To do                                                                                                                                              |
| Bug in today's game                                                            | Seeds that differ only after a hyphen or space, such as review-1 and review-2, are different games. Today the rest is cut off                                                                                                                                                                                              | The two names give different games. The engine takes a number, so whoever turns the text into one must use all of it                                                                                                                                            | 4               | Passes                                                                                                                                             |
| Bug in today's game                                                            | A sacrifice bunt is not an at-bat                                                                                                                                                                                                                                                                                          | A box score with a sacrifice bunt                                                                                                                                                                                                                               | 1               | Passes                                                                                                                                             |
| Bug in today's game                                                            | A hitter who was replaced stays in the batting stats                                                                                                                                                                                                                                                                       | The book keeps every replaced hitter (passes); screen test                                                                                                                                                                                                      | 1, 4            | Passes                                                                                                                                             |
| Reported, not confirmed                                                        | The computer doesn't send a pinch hitter and then have him bunt                                                                                                                                                                                                                                                            | No pinch hitter bunts in his first at-bat, over many games                                                                                                                                                                                                      | 4               | Passes                                                                                                                                             |
| Reported, not confirmed                                                        | No save conflicts in the log at Instant speed                                                                                                                                                                                                                                                                              | A whole game at Instant speed with an empty error log                                                                                                                                                                                                           | 5               | To do                                                                                                                                              |
| Game review of skipped games                                                   | The computer counts how tired its relievers are when it picks one. The engine is given each pitcher's rest and uses it for this too                                                                                                                                                                                        | With two equal arms, the rested one comes in                                                                                                                                                                                                                    | 5               | In the engine; the app still has to pass it                                                                                                        |
| Game review of skipped games                                                   | A team with no starting pitcher roles still rotates its pitchers                                                                                                                                                                                                                                                           | Four games in a row, four starters                                                                                                                                                                                                                              | 5               | To do                                                                                                                                              |
| Game review of skipped games                                                   | Results show extra innings                                                                                                                                                                                                                                                                                                 | Screen test on a ten-inning result                                                                                                                                                                                                                              | 5               | To do                                                                                                                                              |

**[Pull request 331](https://github.com/maniator/blipit-legends/pull/331), real hit locations and fielding, finishes in today's game** with no more tuning. It is written, and it is the source of the new engine's fielding rules. What it doesn't do yet goes only into the new engine: bunts as real balls, runners thrown out going for an extra base, relays, balls off the wall, and foul pop-ups that get caught.

**Also on the list**, from the backlog review of 2026-12-22. These count like the lines above:

| What must stay fixed                                                                                                                                                                                          | Test                                                    | Piece | Now                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----- | ----------------------------------------------- |
| Two different seed texts are two different games, whatever their length or signs. Besides the hyphen above: `worldseries2026` and `worldseries2027` are the same game today, and very long texts all become 0 | Each pair gives different games                         | 4     | To do                                           |
| A sacrifice bunt that scores a run gives the batter a run batted in                                                                                                                                           | A box score with a run-scoring sacrifice bunt           | 3     | Half: the engine does it, no test yet           |
| "Save current game" during a season game can't make a copy whose stats count twice. Today the copy has no link to the season                                                                                  | Finish both the game and the copy: the stats count once | 5     | Passes: it makes no copy (`new-engine.spec.ts`) |
| No error is logged when a manager's decision runs out                                                                                                                                                         | Let one run out on a new game, with an empty error log  | 4     | To do                                           |

### Brought over from pull request 270

[Pull request 270](https://github.com/maniator/blipit-legends/pull/270) (May 2026) gave league and exhibition games their own pages. It has no gameplay code, so the engine doesn't change. These parts are built again on today's code. "270 thread" is "Bring PR 270 into new engine".

| What                                                                                                                                                                                                | Who builds it                                                                    | Done when                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each league game has its own address, `/game/league/<season game id>`, and leaving it leads back to the schedule                                                                                    | 270 thread, on top of [379](https://github.com/maniator/blipit-legends/pull/379) | A reload resumes the game, watched or managed as before. A bookmark never starts a game, and a finished game is never replayed. Tapping a manager notification opens this page, and the menu music stays silent on it: both look only for `/game` today |
| A season can be named when it is made, and renamed later                                                                                                                                            | 270 thread                                                                       | Both work, and an empty name is refused                                                                                                                                                                                                                 |
| A season doesn't start with a missing team (part of LG-4 in the [league requirements](https://github.com/maniator/blipit-legends/blob/master/_bmad-output/planning-artifacts/league-module/prd.md)) | 270 thread                                                                       | It is refused with a plain reason, and nothing is saved                                                                                                                                                                                                 |
| Screen readers read the update banner properly                                                                                                                                                      | 270 thread                                                                       | The emoji are skipped and the button has a name                                                                                                                                                                                                         |
| Each league game keeps its own unfinished game. Today a second one overwrites the first                                                                                                             | Piece 5                                                                          | Two league games left halfway both resume. The page asks one new file, `keptLeagueGame.ts`, made by the 270 thread, so the change stays there and in the code that keeps the game                                                                       |
| More generated city and team names, and the old misspelling "Twirllers" fixed                                                                                                                       | League module, with LG-5                                                         | They come with a new generator version, so older seeds make the same teams                                                                                                                                                                              |
| Moving what a page knows about its game (league or not, watched or managed) out of the page                                                                                                         | Looked at again after pieces 4 and 5                                             | Decided then                                                                                                                                                                                                                                            |
| One file for each step of the season setup page                                                                                                                                                     | Whoever next changes that page                                                   | Nothing visible changes                                                                                                                                                                                                                                 |

Not kept: locking the managed team and hiding Saves in league games, because both take something away; its rules for reusing and naming generated teams, because today's are better; an own address for exhibition games; its two session contexts as written; and clearing a team's nickname when its name changes, because no screen shows it. Playing on from the season's own roster copy when a team is gone is already in 379.

### What happens to what you have

|                           |                                                                                                                                                                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finished games            | Unchanged                                                                                                                                                                                                                           |
| Unfinished games          | Finish on the engine that started them until the old engine is removed. After that you can view and export them, but not continue. The app says so beforehand. Today it keeps three saved games, or a few more if you imported some |
| An unfinished league game | Played again from the first pitch on the new engine, so the season never gets stuck                                                                                                                                                 |
| A season in progress      | Played results stand. Games not yet played use the new engine, under the rules the season started with                                                                                                                              |
| Seeds                     | The same seed plays a different game on the new engine, as the decision card said                                                                                                                                                   |
| Career stats              | Stay together. Each new record notes its engine                                                                                                                                                                                     |

## Risks

| Risk                                                                                                           | What we do about it                                                                                   |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Every baseball idea lands in version 1                                                                         | The "not in version 1" list holds. Adding something means taking something out                        |
| Endless tuning                                                                                                 | Tune in order: pitch, contact, fielding, running. Lock each before the next                           |
| Two engines side by side for long                                                                              | The old one goes as soon as the new one is the default, and stops growing now                         |
| Removing it early leaves no way back                                                                           | The 50 full games, the real phone and the three games you watch all come before the switch, not after |
| Manager Mode gaps found late                                                                                   | It starts right after piece 1, while the baseball is still simple                                     |
| The first steal test is far off: runners were safe 23% of the time in the prototype, against 77% in the majors | The prototype gives the structure. Rules and tuning come from the fielding work                       |
| Slow on phones                                                                                                 | Measured on a real phone before opt-in, not after                                                     |

## Who builds what

<!-- fig:pieces -->

```mermaid
flowchart LR
  p1["1. Core and referee"]:::core --> p2["2. Pitch, swing and call"]
  p1 --> p3["3. Ball, fielders, runners"]
  p1 --> p4["4. Manager Mode, screens"]
  p1 -- "events and saves" --> p5["5. Records, league games"]
  p2 -- "contact" --> p3
  p3 -- "tracks" --> p6["6. 3D and Classic playback"]
  p3 -- "plays" --> p5
  p4 & p5 & p6 --> p7["Last: delete the old engine"]
  classDef core fill:#17633a,color:#fff
```

| Piece                                                                                   | Suggested thread                            | Finished when                                                                                                  |
| --------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **1. Core and referee.** Seats, steps, randomness, events, rules, a simple nine innings | New                                         | 1,000 games finish, saving anywhere works, a scripted person fills a seat                                      |
| **2. Pitch, swing and call**                                                            | "Simulate real pitch locations"             | Strikeouts, walks and called strikes are in range                                                              |
| **3. Ball, fielders and runners**                                                       | "Add real hit locations and fielding"       | Hits, errors, double plays and steals are in range, and every play ends                                        |
| **4. Manager Mode and screens**                                                         | New                                         | Every item on the list passes, with no visible screen change. The steal chance is rechecked once piece 3 is in |
| **5. Records and league games**                                                         | "Fix intentional walks and other game bugs" | Resuming is exact, old saves are untouched, skipped and watched games match, FR-29 to FR-36 pass               |
| **6. 3D and Classic playback**                                                          | The 3D lead's thread                        | Catches and tags land on the recorded moment                                                                   |

Piece 1 goes alone until its interfaces are merged. Then 2, 3 and 4 run together, 5 starts on saves, and 6 starts on sample plays. Pieces 2, 3 and 5 belong to threads that finish their current work first. Every piece is its own pull request to the main branch, with a full code review and a game review. The saved-game layout is settled in piece 1, so piece 5 builds on a fixed one. The last pull request deletes the old engine.

### How editor ratings become engine ratings

The editor's numbers run from 0 to 100; the engine's ratings run from about -20 to 20 around 0, the average player of the teams that the app makes. Those hitters average 50 for contact and power and 45 for speed, and those pitchers 53 for velocity, control and movement. Whoever makes the team sheet uses (rating - that average) / 3 for each, and (rating - 60) / 3 for stamina and fielding, which start at 60. It takes the number itself, not the preset that today's game rounds it to; the presets count from 60. How much a point of fielding is worth is set by the win rates in the list above: about 58% at 100 and 41% at 0, against the same team at 60.

### Left for later pieces by the reviews of piece 1

Four reviewers read the code and watched games. What they called a bug is fixed, with a test for each. These are things piece 1 was never meant to finish, written down so that nobody has to find them again.

- **Piece 2.** Done: strikeouts and home runs are in range, 2% to 3% of homers come off soft contact, and the computer picks its count to run on. What piece 2 leaves behind is under [Left by piece 2](#left-by-piece-2).
- **Piece 3.** Done, each with a test: balls that bend, bounce and come off the wall, dives, leaps, home runs taken away over the fence, relays, foul flies caught, infielders in or back, leads, and runners who move up, score from second and get thrown out. A batter let off by a dropped foul fly is an unearned runner. What it leaves:
  - **Piece 4.** Steals are in range, and the chance shown is held to the race that is then run. Players of average speed are safe about 76% of the time on second, players at the bottom of the scale about 64% and at the top about 92%. The teams that ship with the game are near the bottom, so at the starting threshold of 72% their quickest players sometimes bring up the question, and at 65% most do. FR-19 is checked: over 576,000 races each band of five points with 5,000 tries came within 1 point of its forecast.
  - **Later: running.** Leads are a fixed distance and don't depend on the runner or the pitcher (FR-10 asks for a choice). Rundowns are short and plain. After a winning run has scored, the other runners keep going until the play ends.
  - **Later: scoring.** A batter who takes second while the throw goes elsewhere is credited with a double. An outfielder's wild throw after a catch that gives a runner a base isn't an error. Infield flies are called up to 52 m from the plate, and a few that infielders catch farther out are not.
  - **Later: the computer's steals.** It never runs with two outs, and whether it runs changes in steps with the score and the batter, not little by little. It could need more to spare for slow teams, whose tries are safe only 65% to 69% of the time.
  - **Later: steal questions.** They also come up in lopsided games, and again for a runner who was already held.
  - **Later: lopsided games.** Games are a little too close. In 12,148 real games (Retrosheet, 2021 to 2025) 28.4% were won by one run and 27.9% by five or more. Before the last fixes, 758 games here gave 33.5% and 20.2%, and extra innings came up in 12.0% instead of 8.7%. Shutouts are right (13.3% against 13.2%).
  - **Later: the bat.** Too many balls leave at more than 115 mph (1.5% of fair ones) and too few at 95 to 105.
  - **Later: fielding.** A slow roller past the mound is mostly a single. A pitcher doesn't cover home on a wild pitch any faster than anyone else. Height will change how far a fielder reaches (`REACH` in `physics/move.ts` is the place for it). The check of FR-13, that hidden facts never change a choice, isn't a test yet, and it would fail: how fast a runner's legs are on this play and how quickly a fielder reacts are rolled before it, and everyone sees them. FR-3's limit of one chase and one throw isn't enforced; a chase ends after four throws. FR-11 is checked for fielding and speed on 260 balls, and the other ratings wait for piece 2.
- **Piece 5, from the review of piece 4.** Done: exhibition games on the new engine are saved, resumed, exported and counted in the stats, so the notice about the oldest save and "Save current game" are right for them too. League games are kept, continued and counted, and skipped ones are played by it: half a second a game on the test machine, in short turns, so the page stays usable. Their box scores also keep errors, the batting order with substitutes, and the winning and losing pitcher.
- **Piece 5, left for league games.** The play-by-play starts empty after a reload, as it does today, although the book has the play list that FR-36 asks for. A finished exhibition game whose stats were not counted, because the app closed in that moment, is counted only when somebody opens it again; a league game is counted as soon as a league page opens. Half a second a game is still to be measured on a phone (NFR-2); more than half of it goes into working out steal chances. The rest of a pitcher decides who starts, but the engine isn't told of it yet. FR-29 to FR-31 have no test over many whole seasons yet. Importing still goes past three saves, for both engines; the same rule as for new games, with its warning, comes with the backup file. An older copy of a game that was counted already can be imported and played to another end, and its stats then mix two runs, as they can today.
- **Piece 6, from the review of piece 4.** The play events that 3D reads can't say everything the new engine does: a runner thrown out at home or tagged between bases, a batter who reaches first on a dropped third strike, and runners who move up on a wild pitch or a passed ball. The score, the bases and the play-by-play are right; only the 3D picture is wrong. It has to come from the engine's own track.
- **Piece 5.** A reliever who comes in with a small lead and gets only the last out or two earns no save. Today's game has the same gap.
- **Piece 6, first part, done.** Each pitch in a game on the new engine carries what the engine recorded (`recorded` on the pitch event): its flight, the batter's answer, the call, the launch, the ball's path and where everybody was. 3D shows the pitch's own time, spot and bend, the bat coming through early or late and over or under, misses that miss, fouls that follow the engine's own path until a seat, the screen or the ground stops them, fielders who run for the ones that stay up, and hit batters, who turn into it, fold up and shake it off.
- **Piece 6, still to do.** The ball in play, fielders, runners, throws and tags from the engine's track. Until then a foul that is caught is drawn in fair ground. Also: a pitch that gets past the catcher still lands in the mitt; a batter who squares and pulls the bat back is drawn taking the pitch; `foulLaunch` derives a launch for fouls that come without one, and goes away once every foul has one; the announcers have no recordings yet of the hit batter lines; and the check of FR-22 over 200 games.
- **Piece 6.** A picture of a home run taken away: `robbed` on the finished play marks one, and the glove is up to 3.4 m high, over a fence of 2.6. The trot around the bases after a home run.
- **Before the switch.** How tired a pitcher looks in 3D (`weariness.ts`) still follows today's rounded stamina. With stamina far from 60 he looks tired up to 20 pitches after or 10 before the new engine tires him. Play the same 100 games in Firefox and Safari. Chromium and the test machine already agree on every one.

### Left by piece 2

- **Piece 3.** Done: the ball flies for real, and .295 of balls in play fall for hits.
- **Later, when a person can bat.** The question "swing?" gives the exact arrival time, and the `pitch` event the exact place. A person should get a guess, as the computer's batter does. Pitchers also all throw the same four pitches in about the same shares.
- **Not settled.** What share of pitches is swung at or in the zone on each count is our own estimate, except 3-0. The totals are measured against Baseball Savant's league row for 2026, which we read in search results and not at the source.

## Still open

None of these stops piece 1.

1. **Defensive shift.** The majors banned it in 2023, and it is off by default here. Plan: keep the button as it is. It could become a legal version, with two infielders on each side of second.
2. **Combined walk-or-steal prompt.** It can't come up today, because its conditions rule each other out. Plan: keep it listed and note that.

### Assumed, not confirmed

- You are the final judge of whether it looks like TV.
- The umpire miss rate follows the majors rather than the 1% to 7% first guess.

## Manager Mode checklist

Taken from today's code. **Fixed** means it changes on purpose.

**Prompts**

1. Steal: under two outs, next base open, chance above your threshold
2. The steal chance shown. **Fixed:** it is held to real races by a test
3. Bunt: from the 6th, tied or down one or two, at most one ball and one strike; nobody out with a runner on first or second, or one out with a runner on second
4. 3-0: take or swing. **Fixed:** take never swings, for the computer's batters too
5. 0-2: protect or normal swing. **Fixed:** protect also cuts misses, not just swings more often
6. Intentional walk: from the 7th, two outs, first base open, runner on second or third, score within two and the fielding team down no more than one. **Fixed:** the fielding manager is asked, not the batting one, and the computer never answers for you
7. Pinch hitter: from the 7th, under two outs, runner in scoring position, before the first pitch
8. Pinch-hit details: ranked bench, matchup, tiredness, pitcher's hand
9. Pinch hit by style, five of them, when the bench is empty
10. Defensive shift: once per half inning at a 0-0 count, off by default
11. Combined walk-or-steal prompt (can't come up today)
12. Which prompt comes first when several apply
13. One batting prompt per batter once answered or skipped
14. No batting prompt on the pitch after an intentional walk

**Waiting and notifications**

15. The game holds while a prompt is open, even at Instant speed
16. Ten-second countdown, then skip
17. Decision chime, silent when muted
18. Browser notification when the app is hidden, closed once answered
19. Notification buttons for every kind of prompt, pinch hit by style included
20. Old notification taps do nothing
21. Permission badge: on, blocked or ask

**Settings**

22. Manager Mode on or off during a game, and which team you manage
23. Five team strategies, changeable during a game
24. Two steal thresholds; the computer's can't be set above yours
25. On and off switches for steal, bunt, walk, pinch hitter and shift
26. Slider for how soon the computer changes pitchers
27. Reset with confirmation, and the alternative starting values
28. Settings come back with a save. League games you only watch show the Simulation Style panel instead, and phones pause while the tuning panel is open

**Substitutions**

29. Replace a batter at any time, keeping the count
30. Nobody returns once taken out
31. Change pitchers at any time, relievers only
32. Substitute while a prompt is open
33. Batters-faced count, with a mild mark at 12 and tired at 18

**Computer manager**

34. Strategy chosen from the situation
35. **Fixed:** decided by rules alone, with no dice (FR-37). Its steals, bunts, 3-0 takes, two-strike protection, intentional walks, pinch hitters and shifts
36. Its pitching changes
37. Tiredness of pitchers and hitters

**Records**

38. Decision log. **Fixed:** it also lists the computer's moves and unprompted substitutions
39. Manager lines in the play-by-play
40. Box score and career stats, saved once
41. Saves, holds and blown saves
42. Season results and standings. **Fixed:** watched and skipped games tire pitchers the same way

Pinch runners joined this list when [pull request 300](https://github.com/maniator/blipit-legends/pull/300) merged.

**Where each item is tested on the new engine.** Tests in `managerMode.test.ts` and `managerModeScreens.test.tsx` carry the item's number in their name. The files are in `src/features/gameplay/engineAdapter/` unless another folder is given.

| Items         | Tested in                                                                                                                                                                                 | Now                                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 to 14       | `managerMode.test.ts`, the computer's own 3-0 takes (4) included                                                                                                                          | Pass, except that protecting the plate cuts misses (5): piece 2. The steal prompt (1) works, but the teams that ship are too slow to be offered one until piece 3 tunes the race |
| 15 to 20      | `managerModeScreens.test.tsx` and `managerMode.test.ts`; 15, 16 and 18 also in the real app, `e2e/tests/new-engine.spec.ts`. The mute (17) is in the sound code, the same on both engines | Pass                                                                                                                                                                             |
| 21, 27        | The badge: `ManagerModeControls.test.tsx`, the same on both engines. The reset: `e2e/tests/new-engine.spec.ts`, with its confirmation and both sets of starting values                    | Pass                                                                                                                                                                             |
| 22 to 26      | `managerMode.test.ts`                                                                                                                                                                     | Pass                                                                                                                                                                             |
| 28            | The phone pause: `e2e/tests/new-engine.spec.ts`                                                                                                                                           | Half: saves and watched league games wait for piece 5                                                                                                                            |
| 29 to 33      | `managerMode.test.ts`, and in the real app while a prompt is open; the marks (33) in `SubstitutionPanel.test.tsx`                                                                         | Pass                                                                                                                                                                             |
| 34 to 39      | `managerMode.test.ts`; the no-dice rule (35) also in `packages/engine/src/brains/manager.test.ts`; how a game ends (39) in `lines.test.ts`                                                | Pass                                                                                                                                                                             |
| 40            | `wholeGames.test.ts`: every number on the screens matches the engine's box score                                                                                                          | Half: storing them once waits for piece 5                                                                                                                                        |
| 41, 42        | The engine keeps them, but no test has a scene for each yet                                                                                                                               | To do: piece 5 stores results and tests them                                                                                                                                     |
| Pinch runners | `managerMode.test.ts` and `managerModeScreens.test.tsx`, with and without a steal question open                                                                                           | Pass                                                                                                                                                                             |
| No lost order | `scripts/new-engine/no-lost-order.ts` over 10,000 games, a few of them in every test run                                                                                                  | Pass: 386,836 orders after the reviews' fixes, none lost                                                                                                                         |
