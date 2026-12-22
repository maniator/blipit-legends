import type { BoothLine } from "@feat/broadcast/booth/types";
import type { State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import type { Deck } from "./deck";
import type { SpokenPlayer } from "./names";
import { positionOf, positionWord, spokenPlayer, spokenTeam } from "./names";
import * as PRE from "./phrases/pregame";
import type { Tokens } from "./tokens";
import { teamTokens } from "./tokens";
import { activePitcherId } from "./view";
import { ordinal, secondsFor } from "./words";

/** Introductions before the first pitch. */

/** Told once the starting pitchers have been introduced, so nobody does it again. */
export const STARTERS_TOLD = "starting pitchers";
/** Hitters in one breath, and in one caption. The graphics turn over at the same places. */
const IN_ONE_BREATH = 3;
/** Seconds between two lines on the air. */
const GAP = 0.15;
/** With fewer names than this in an order there is nothing to read out. */
const WORTH_READING = 5;

/** Under the names the deck swaps for surnames when the booth is recorded. */
const nameTokens = (key: string, player: SpokenPlayer | null, recorded: boolean): Tokens =>
  player?.named
    ? {
        [key]: recorded ? player.last : player.short,
        [`${key}Full`]: recorded ? player.last : player.full,
      }
    : {};

export const starters = (booth: Booth, state: State): BoothLine[] => {
  const { deck, style, available, recorded } = booth;
  const pitcher = (team: 0 | 1) => {
    const id = activePitcherId(state, team);
    return id ? spokenPlayer(state, team, id) : null;
  };
  const tokens = {
    ...teamTokens("away", spokenTeam(state.teamLabels[0])),
    ...teamTokens("home", spokenTeam(state.teamLabels[1])),
    ...nameTokens("awayPitcher", pitcher(0), recorded()),
    ...nameTokens("homePitcher", pitcher(1), recorded()),
  };
  const fit = { maxSeconds: available, strict: true };
  const text =
    (style === "radio" ? deck.draw(PRE.STARTERS_RADIO, tokens, fit) : null) ??
    deck.draw(
      PRE.STARTERS.filter((line) => line.includes("{homePitcher")),
      tokens,
      fit,
    ) ??
    deck.draw(PRE.STARTERS, tokens, fit);
  if (text) deck.tell(STARTERS_TOLD);
  return pbp(text, "engaged", PRIORITY.setup);
};

const placeOf = (slot: number, size: number): keyof typeof PRE.PLACE =>
  slot === 0 ? "first" : slot === 3 ? "fourth" : slot === size - 1 ? "last" : "other";

/** The estimate allows for a device's voice. The recorded one reads a list out faster. */
const RECORDED_PACE = 0.85;
const paceOf = ({ recorded }: Booth): number => (recorded() ? RECORDED_PACE : 1);

/** The name with it wherever that can be said. A place alone is for a name nobody recorded. */
const sayPlace = (deck: Deck, bank: readonly string[], tokens: Tokens): string | null =>
  deck.draw(
    bank.filter((text) => text.includes("{name}")),
    tokens,
  ) ?? deck.draw(bank, tokens);

/** A batting order is read whole or not at all: nobody's place may be lost to the clock. */
export const lineup = (booth: Booth, state: State, team: 0 | 1): BoothLine[] => {
  const { deck, available, recorded } = booth;
  const size = state.lineupOrder[team].length || 9;
  const hitters = Array.from({ length: size }, (_, slot) => {
    const id = resolveBatterPlayerId(state, team, slot);
    const player = spokenPlayer(state, team, id);
    const position = positionOf(state, team, id);
    const tokens = {
      ...nameTokens("name", player, recorded()),
      place: ordinal(slot + 1),
      plays: PRE.PLAYS[position ?? ""],
      position: positionWord(position),
    };
    return { named: player.named, slot, tokens };
  });
  if (hitters.filter(({ named }) => named).length < WORTH_READING) return [];

  const heading =
    deck.draw(
      team === 0 ? PRE.LINEUP : PRE.LINEUP_NEXT,
      teamTokens("team", spokenTeam(state.teamLabels[team])),
    ) ?? deck.draw([PRE.LINEUP_UNNAMED[team]], {});
  const spare = (lines: BoothLine[]) =>
    available - secondsFor(lines) * paceOf(booth) - lines.length * GAP;
  const read = (bankOf: (slot: number) => readonly string[]): BoothLine[] | null => {
    const words = hitters.map(({ slot, tokens }) => sayPlace(deck, bankOf(slot), tokens));
    if (words.some((text) => text === null)) return null;
    const breaths = Array.from({ length: Math.ceil(size / IN_ONE_BREATH) }, (_, i) =>
      words.slice(i * IN_ONE_BREATH, (i + 1) * IN_ONE_BREATH).join(" "),
    );
    if (heading) breaths[0] = `${heading} ${breaths[0]}`;
    const lines = breaths.flatMap((text) => pbp(text, "engaged", PRIORITY.setup));
    return spare(lines) >= 0 ? lines : null;
  };
  const order = read((slot) => PRE.PLACE[placeOf(slot, size)]) ?? read(() => PRE.PLACE_SHORT);
  if (!order) return [];
  const after = [
    pbp(deck.draw(PRE.LINEUP_END, {}), "engaged", PRIORITY.insight),
    reply(color(deck.draw(PRE.LINEUP_REPLY, {}, { by: "color" }), "engaged", PRIORITY.insight)),
  ];
  return after.reduce(
    (said, more) => (spare([...said, ...more]) >= 0 ? [...said, ...more] : said),
    order,
  );
};
