import type { BoothLine } from "@feat/broadcast/booth/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type { ShiftEvent, SubstitutionEvent } from "@feat/gameplay/context/playEvents";

import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { spokenPlayer, spokenTeam } from "./names";
import * as BREAK from "./phrases/breaks";
import { MANAGER_STORY } from "./phrases/managerMoves";
import { once, react } from "./react";
import type { Tokens } from "./tokens";
import { flag, teamTokens, viewTokens } from "./tokens";
import { buildView } from "./view";
import { plural, secondsFor, spell } from "./words";

/** What the managers do, and what came of it. */

const JOSIE = { by: "color" } as const;

/**
 * A decision that has now had its consequence. Told after the play if there is time, or else as
 * the next hitter comes up or the inning ends. Each pair is told once a game.
 */
export const managerStory = (booth: Booth, spare = 0): BoothLine[] => {
  const story = booth.memory.story();
  if (!story) return [];
  // Half a story is worse than none, so both lines have to fit.
  const pairs = MANAGER_STORY[story].filter(
    (pair) =>
      !booth.deck.hasTold(pair[0]) &&
      secondsFor(pair.map((text) => ({ text }))) <= booth.available - spare,
  );
  const fact = booth.deck.draw(
    pairs.map(([said]) => said),
    {},
    { maxSeconds: booth.available, strict: true },
  );
  const pair = pairs.find(([said]) => said === fact);
  if (!fact || !pair) return [];
  booth.deck.tell(fact);
  booth.memory.storyTold();
  const answer = booth.deck.draw([pair[1]], {}, JOSIE);
  return [
    ...pbp(fact, "engaged", PRIORITY.insight),
    ...reply(color(answer, "engaged", PRIORITY.insight)),
  ];
};

/** Seconds left free after the news of a move, because another often follows at once. */
const HANDOVER = 1;

/** Somebody who came off the bench to hit is not "the first baseman" on that trip. */
export const pinchHitter = (id: string): string => `pinch:${id}`;

export const substitution = (booth: Booth, event: SubstitutionEvent): BoothLine[] => {
  const { deck } = booth;
  const { team, inId, outId, before } = event;
  const ks = before.pitcherGameLog[team]?.find((entry) => entry.pitcherId === outId);
  const incoming = spokenPlayer(event.after, team, inId);
  const outgoing = spokenPlayer(before, team, outId);
  const pitching = event.kind === "pitching_change";
  if (!pitching) deck.tell(pinchHitter(inId));
  const tokens: Tokens = {
    ...viewTokens(buildView(event.after)),
    ...teamTokens("team", spokenTeam(before.teamLabels[team])),
    inShort: incoming.named ? incoming.short : undefined,
    inFull: incoming.named ? incoming.full : undefined,
    out: outgoing.named ? outgoing.short : undefined,
    ifUnnamed: flag(!incoming.named),
    thrown: ks && ks.pitchesThrown > 1 ? spell(ks.pitchesThrown) : undefined,
    ks: ks && ks.strikeoutsRecorded > 0 ? plural(ks.strikeoutsRecorded, "strikeout") : undefined,
  };
  const news = pitching ? BREAK.PITCHING_CHANGE : BREAK.PINCH_HITTER;
  const view = pitching ? BREAK.PITCHING_CHANGE_COLOR : BREAK.PINCH_HITTER_COLOR;
  const call = pbp(
    deck.draw(news, tokens, { maxSeconds: booth.available - HANDOVER }),
    "engaged",
    PRIORITY.call,
  );
  const talk = react(
    booth,
    pitching ? "after_pitching_change" : "after_pinch_hitter",
    {},
    secondsFor(call),
  );
  if (talk.length) return [...call, ...talk];
  return [
    ...call,
    ...(pitching ? pbp(deck.draw(BREAK.PITCHER_EXIT, tokens), "calm", PRIORITY.setup) : []),
    ...reply(color(once(booth, deck.draw(view, tokens, JOSIE)), "calm", PRIORITY.insight)),
  ];
};

const shift = (booth: Booth, event: ShiftEvent): BoothLine[] => {
  const tokens = viewTokens(buildView(event.after));
  const bank = event.on ? BREAK.SHIFT_ON : BREAK.SHIFT_OFF;
  const news = pbp(
    booth.deck.draw(bank, tokens, { maxSeconds: booth.available - HANDOVER }),
    "calm",
    PRIORITY.call,
  );
  const talk = event.on ? react(booth, "after_shift", {}, secondsFor(news)) : [];
  if (talk.length) return [...news, ...talk];
  return [
    ...news,
    ...(event.on
      ? reply(
          color(
            once(booth, booth.deck.draw(BREAK.SHIFT_COLOR, tokens, JOSIE)),
            "calm",
            PRIORITY.insight,
          ),
        )
      : []),
  ];
};

export const decision = (booth: Booth, event: PlayEvent, presented: State): BoothLine[] => {
  if (event.kind === "defensive_shift") return shift(booth, event);
  const pending = presented.pendingDecision;
  if (!pending) return [];
  const tokens = viewTokens(buildView(presented));
  const news = pbp(
    booth.deck.draw(BREAK.DECISION[pending.kind] ?? [], tokens),
    "engaged",
    PRIORITY.setup,
  );
  const talk = react(booth, "while_deciding", {}, secondsFor(news));
  if (talk.length) return [...news, ...talk];
  return [
    ...news,
    ...reply(
      color(
        once(booth, booth.deck.draw(BREAK.DECISION_REPLY, tokens, JOSIE)),
        "calm",
        PRIORITY.chatter,
      ),
    ),
  ];
};
