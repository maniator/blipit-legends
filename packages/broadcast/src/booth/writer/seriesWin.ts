import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import { prizeOf } from "../../timeline/celebration/party";
import type { BoothLine, Energy } from "../types";
import type { BattedBall, Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import type { Ending, LastPlay, Talk } from "./phrases/playoffs";
import {
  FOR_THE_LOSERS,
  GOES_TO,
  LAST_PLAY,
  SERIES_WON,
  TITLE_WON,
  WHO_WINS,
} from "./phrases/playoffs";
import type { Tokens } from "./tokens";
import { canFill, fill } from "./tokens";
import { sentenceCase } from "./words";

/** The big call of a series, and what the two of them will say after it. */
export interface SeriesCall {
  prize: "series" | "title";
  /** Null once it has been made. */
  call: string | null;
  talk: Talk;
}

/** A lead of this many runs has nobody holding their breath. */
const EASY = 6;

const lastPlayOf = (
  event: PitchEvent | StealEvent,
  ball: BattedBall | undefined,
): LastPlay | null => {
  if (event.kind === "steal") return "tag";
  switch (event.result) {
    case "ground_out":
      return ball?.fielder === "1B" ? "first" : "ground";
    case "fielders_choice":
      return "ground";
    case "line_out":
      return "line";
    case "double_play":
      return "double";
    default:
      // Nobody is out on a hit but a runner who wanted more.
      return isHit(event) ? "tag" : null;
  }
};

const isHit = ({ result }: PitchEvent): boolean =>
  result === "single" || result === "double" || result === "triple";

const isFly = (event: PitchEvent | StealEvent): boolean =>
  event.kind === "pitch" && (event.result === "fly_out" || event.result === "pop_out");

const endingsFor = (
  event: PitchEvent | StealEvent,
  { prize, atBat }: { prize: "series" | "title"; atBat: boolean },
): readonly Ending[] => {
  const strikeout = event.kind === "pitch" && event.result === "strikeout";
  if (prize === "series") return SERIES_WON[atBat ? "atBat" : strikeout ? "strikeout" : "out"];
  if (atBat) return TITLE_WON.atBat;
  if (strikeout) return TITLE_WON.strikeout;
  if (isFly(event)) return TITLE_WON.fly;
  const [away, home] = event.after.score;
  return TITLE_WON[Math.abs(away - home) >= EASY ? "easy" : "close"];
};

const isSayable = ({ deck }: Booth, talk: Talk): boolean =>
  talk.every(([by, words]) => deck.offers([words], by));

const pick = <Choice>(booth: Booth, label: string, choices: readonly Choice[]): Choice | null =>
  choices[Math.floor(booth.deck.roll(label) * choices.length)] ?? null;

/**
 * What Walt calls when this play wins a playoff series, or null for any other play. With recorded
 * voices it is also null until every word of one of the endings is recorded: then the usual end of
 * a game is called.
 */
export const seriesCall = (
  booth: Booth,
  event: PitchEvent | StealEvent,
  { tokens, ball }: { tokens: Tokens; ball?: BattedBall },
): SeriesCall | null => {
  const prize = prizeOf(event);
  const { series, score } = event.after;
  if (!event.endsGame || prize === "game" || !series) return null;
  const winner = score[0] > score[1] ? 0 : 1;
  const { deck } = booth;
  const who = [WHO_WINS.named, WHO_WINS[winner === 1 ? "home" : "away"]]
    .filter((words) => canFill(words, tokens))
    .map((words) => sentenceCase(fill(words, tokens)))
    .find((words) => deck.offers([words], "play_by_play"));
  const play = lastPlayOf(event, ball);
  const facts: Tokens = {
    who,
    next: series.next ? GOES_TO[series.next] : undefined,
    // A catch that was called as it was made isn't called again.
    lastPlay: play && booth.caught !== event.seq ? LAST_PLAY[play] : "",
  };
  const ready = endingsFor(event, { prize, atBat: winner === event.battingTeam })
    .filter(({ call }) => canFill(call, facts))
    .map(({ call, talk }) => ({ prize, talk, call: fill(call, facts).trim() }))
    .filter(({ call, talk }) => deck.offers([call], "play_by_play") && isSayable(booth, talk));
  return pick(booth, "series", ready);
};

/** Walt's call, once. */
export const makeCall = (made: SeriesCall): BoothLine[] => {
  const lines = pbp(made.call, "electric", PRIORITY.call);
  made.call = null;
  return lines;
};

const say = (talk: Talk, energy: Energy, priority: number): BoothLine[] =>
  talk.flatMap(([by, words], i) => {
    const line = (by === "color" ? color : pbp)(words, energy, priority);
    return i ? reply(line) : line;
  });

/** Jim's answer, and a word for those who lost. */
export const afterSeries = (booth: Booth, made: SeriesCall): BoothLine[] => {
  const losers = FOR_THE_LOSERS[made.prize].filter((talk) => isSayable(booth, talk));
  return [
    ...makeCall(made),
    ...say(made.talk, "calm", PRIORITY.score),
    ...say(pick(booth, "losers", losers) ?? [], "calm", PRIORITY.insight),
  ];
};
