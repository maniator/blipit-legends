import type { State } from "@feat/gameplay/context/index";

import type { BoothLine } from "../types";
import { gameMoments } from "./banter/moments";
import type { Moment } from "./banter/parse";
import { commercial } from "./commercials";
import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { spokenPlayer, spokenTeam } from "./names";
import * as BREAK from "./phrases/breaks";
import { promo } from "./promos";
import type { Tokens } from "./tokens";
import { flag, viewTokens } from "./tokens";
import { buildView } from "./view";
import { plural, secondsFor } from "./words";

/** The longer waits: between halves, and the seventh-inning stretch. */

export const halfBreak = (booth: Booth, presented: State): BoothLine[] => {
  const { deck } = booth;
  booth.sinceReset = 0;
  // `presented` is already in the new half; describe the one that just finished.
  const next = presented.atBat;
  const team = (1 - next) as 0 | 1;
  const inning = next === 1 ? presented.inning : presented.inning - 1;
  if (inning < 1) return [];
  const finished = buildView({ ...presented, inning, atBat: team });
  const reached = presented.playLog.filter((p) => p.inning === inning && p.half === team);
  const walks = reached.filter((p) => p.event === 4).length;
  const hits = reached.length - walks;
  const runs = presented.inningRuns[team][inning - 1] ?? 0;
  const tokens: Tokens = {
    ...viewTokens(finished),
    point: next === 1 ? "middle" : "end",
    runsWord: plural(runs, "run"),
    hitsWord: hits > 0 ? plural(hits, "hit") : "no hits",
  };
  const order = presented.lineupOrder[next];
  const due = [0, 1, 2].map((i) => {
    const id = order[(presented.batterIndex[next] + i) % Math.max(1, order.length)];
    return id ? spokenPlayer(presented, next, id) : null;
  });
  const quiet = runs === 0 && reached.length === 0 && inning <= 9;
  const recap = runs > 0 ? BREAK.HALF_RUNS : quiet ? BREAK.HALF_IN_ORDER : BREAK.HALF_EMPTY;
  const coming = spokenTeam(presented.teamLabels[next]);
  const ahead: Tokens = {
    next: coming.short,
    ifPlural: flag(coming.takesPluralVerb),
    due: due.every(Boolean)
      ? `${due[0]?.short}, ${due[1]?.short}, and ${due[2]?.short}`
      : undefined,
    firstUp: due[0]?.last,
  };
  const where =
    deck.draw(BREAK.LINE_AT_BREAK, tokens) ??
    deck.draw(BREAK.LEADER_AT_BREAK, tokens) ??
    deck.draw(BREAK.POINT_AT_BREAK, tokens);
  const score = pbp(where, "engaged", PRIORITY.score);
  const upNext = () => pbp(deck.draw(BREAK.DUE_UP, ahead), "calm", PRIORITY.insight);
  const sponsored = [...commercial(booth, presented), ...promo(booth, presented)];
  const hasRoom = secondsFor([...score, ...sponsored]) <= booth.available;
  // On TV the score is on the screen, so it makes way when there isn't time for both.
  if (sponsored.length && (hasRoom || booth.style === "television")) {
    return [...(hasRoom ? score : []), ...sponsored, ...upNext()];
  }
  const half: Moment[] = [
    ...(runs > 0 ? ["break_runs" as const] : quiet ? ["break_quiet" as const] : []),
  ];
  // Between innings the conversation comes before the recap, which is on the scorebug anyway.
  const chat =
    deck.roll("break") < (booth.style === "radio" ? 0.85 : 0.62)
      ? booth.banter.choose({
          slot: "break",
          moments: [...gameMoments(finished, inning), ...half],
          seconds: booth.available - secondsFor(score),
          priority: PRIORITY.setup + 1,
        })
      : [];
  return [...pbp(deck.draw(recap, tokens), "calm", PRIORITY.setup), ...score, ...chat, ...upNext()];
};

export const stretch = (booth: Booth): BoothLine[] => {
  const news = pbp(booth.deck.draw(BREAK.STRETCH, {}), "engaged", PRIORITY.setup);
  const chat = booth.banter.choose({
    slot: "break",
    moments: ["stretch"],
    seconds: booth.available - secondsFor(news),
    priority: PRIORITY.insight,
  });
  if (chat.length) return [...news, ...chat];
  const answer = booth.deck.draw(BREAK.STRETCH_REPLY, {}, { by: "color" });
  return [...news, ...reply(color(answer, "calm", PRIORITY.insight))];
};
