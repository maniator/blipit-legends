import {
  canPlay,
  isShortOfPitchers,
  playersShort,
  shortRosterText,
} from "@feat/customTeams/shortRoster";

import type { LeagueRoster } from "./leagueRosters";

const FULL = 26;

const howMany = (short: number, all: number): string => {
  if (all === 1) return "Your team has";
  if (short === all) return `All ${all} of your teams have`;
  return `${short} of your ${all} teams ${short === 1 ? "has" : "have"}`;
};

/** "6 of your 8 teams have fewer than 26 players, so their pitchers will tire quickly." */
const shortText = (teams: readonly LeagueRoster[]): string => {
  const short = teams.filter(({ roster }) => playersShort(roster) > 0);
  if (short.length === 0) return "";
  const tiring = short.filter(({ roster }) => isShortOfPitchers(roster)).length;
  const whose = short.length === 1 ? "its" : tiring < short.length ? "some of their" : "their";
  const soWhat = tiring > 0 ? `, so ${whose} pitchers will tire quickly` : "";
  return `${howMany(short.length, teams.length)} fewer than ${FULL} players${soWhat}.`;
};

/** "Otters and Reno Bears can’t play yet: a team needs nine hitters and a pitcher." */
const cannotPlayText = (teams: readonly LeagueRoster[]): string => {
  const names = teams.filter(({ roster }) => !canPlay(roster)).map(({ name }) => name);
  if (names.length === 0) return "";
  const list = new Intl.ListFormat("en-US").format(names);
  return `${list} can’t play yet: a team needs nine hitters and a pitcher.`;
};

/** What the window says about these teams, a paragraph each. */
export const shortRostersText = (teams: readonly LeagueRoster[]): string[] => {
  const paragraphs = [shortText(teams), cannotPlayText(teams)].filter(Boolean);
  const last = paragraphs.length - 1;
  return paragraphs.map((text, i) =>
    i === last ? `${text} Want to call some up before Opening Day?` : text,
  );
};

/** What one team needs, such as "9 players short, no backup catcher". Null when nothing. */
export const needsText = ({ roster }: Pick<LeagueRoster, "roster">): string | null => {
  const short = shortRosterText(roster);
  if (canPlay(roster)) return short;
  return short ? `${short}. Can’t play yet` : "Can’t play yet";
};
