import { CITIES } from "@feat/customTeams/generation/nameConstants";
import type { State } from "@feat/gameplay/context/index";
import { generateRoster } from "@shared/utils/roster";

export interface SpokenPlayer {
  id: string;
  /** Usual reference: a surname, or "the catcher" when the roster has no names. */
  short: string;
  /** The surname, also when somebody else on the field shares it. */
  last?: string;
  /** First reference: full name, or "the Foxes catcher". */
  full: string;
  named: boolean;
}

export interface SpokenTeam {
  /** "the Foxes", or "Mesa" when the label is a bare place name. */
  short: string;
  full: string;
  /** Without the article, for headlines: "Foxes four, Kites two". */
  bare: string;
  takesPluralVerb: boolean;
  city?: string;
}

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;
const PARTICLES = new Set([
  "de",
  "la",
  "del",
  "da",
  "dos",
  "van",
  "von",
  "der",
  "den",
  "st.",
  "mc",
]);

export const surname = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length > 2 && SUFFIX.test(parts[parts.length - 1])) parts.pop();
  let start = parts.length - 1;
  while (start > 1 && PARTICLES.has(parts[start - 1].toLowerCase())) start--;
  return parts.slice(Math.max(0, start)).join(" ");
};

/** Nicknames whose shape does not give them away: two words, or a plural without an "s". */
const IRREGULAR = /\b(red sox|white sox|blue jays|moose|bison|lynx)$/i;

export const spokenTeam = (label: string): SpokenTeam => {
  const name = label.trim() || "the club";
  const city = CITIES.find((c) => name.startsWith(`${c} `));
  const words = name.split(/\s+/);
  const last = words[words.length - 1];
  const nickname = city
    ? name.slice(city.length + 1)
    : (name.match(IRREGULAR)?.[0] ?? (/[^s]s$/i.test(last) ? last : null));
  if (!nickname) return { short: name, full: name, bare: name, takesPluralVerb: false };
  return {
    short: `the ${nickname}`,
    full: words.length > 1 ? `the ${name}` : `the ${nickname}`,
    bare: nickname,
    takesPluralVerb: true,
    city: city ?? (name.slice(0, -nickname.length).trim() || undefined),
  };
};

const POSITION_WORDS: Record<string, string> = {
  P: "pitcher",
  SP: "pitcher",
  RP: "pitcher",
  C: "catcher",
  "1B": "first baseman",
  "2B": "second baseman",
  "3B": "third baseman",
  SS: "shortstop",
  LF: "left fielder",
  CF: "center fielder",
  RF: "right fielder",
  DH: "designated hitter",
};

export const positionWord = (position: string | undefined): string | undefined =>
  position ? POSITION_WORDS[position] : undefined;

/** Defensive slot the player was assigned for this game, if the game knows it. */
export const positionOf = (state: State, team: 0 | 1, id: string): string | undefined => {
  if (state.rosterPitchers[team]?.includes(id)) return "P";
  const slot = state.lineupOrder[team]?.indexOf(id) ?? -1;
  return (
    (slot >= 0 ? state.lineupPositions[team]?.[slot] : undefined) ??
    state.playerOverrides[team]?.[id]?.position
  );
};

const nicknameOf = (state: State, team: 0 | 1, id: string): string | undefined =>
  state.playerOverrides[team]?.[id]?.nickname?.trim() || undefined;

/** Anyone else in either dugout answering to the same surname? Then use full names. */
const isAmbiguous = (state: State, id: string, last: string): boolean =>
  ([0, 1] as const).some((team) =>
    Object.entries(state.playerOverrides[team] ?? {}).some(
      ([other, custom]) => other !== id && !!custom.nickname && surname(custom.nickname) === last,
    ),
  );

export const spokenPlayer = (state: State, team: 0 | 1, id: string): SpokenPlayer => {
  const nickname = nicknameOf(state, team, id);
  if (nickname) {
    const last = surname(nickname);
    return {
      id,
      short: isAmbiguous(state, id, last) ? nickname : last,
      last,
      full: nickname,
      named: true,
    };
  }
  const roster = generateRoster(state.teams[team]);
  const stock = [...roster.batters, roster.pitcher].find((p) => p.id === id);
  const role =
    positionWord(positionOf(state, team, id)) ??
    (stock ? positionWord(stock.position) : undefined) ??
    "hitter";
  const club = spokenTeam(state.teamLabels[team]).bare;
  return { id, short: `the ${role}`, full: `the ${club} ${role}`, named: false };
};
