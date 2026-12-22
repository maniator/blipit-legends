import type { PitcherLogEntry, State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";
import { generateRoster } from "@shared/utils/roster";
import type { BatterStat } from "@shared/utils/stats/computeBattingStatsFromLogs";
import {
  computeBattingStatsFromLogs,
  emptyBatterStat,
} from "@shared/utils/stats/computeBattingStatsFromLogs";

/** Read-only lookups over game state for the scorebug and graphics. No rules live here. */

type Team = 0 | 1;

export const playerName = (state: State, team: Team, id: string | null): string => {
  if (!id) return "Runner";
  const nickname = state.playerOverrides[team]?.[id]?.nickname?.trim();
  if (nickname) return nickname;
  const { batters, pitcher } = generateRoster(state.teams[team]);
  return [...batters, pitcher].find((player) => player.id === id)?.name ?? id.slice(0, 8);
};

const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;

/** Surname, keeping a generational suffix: "Al Ortiz Jr." becomes "Ortiz Jr.". */
export const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name.trim();
  const take = SUFFIX.test(parts[parts.length - 1]) && parts.length > 2 ? 2 : 1;
  return parts.slice(-take).join(" ");
};

export const currentBatterId = (state: State): string =>
  resolveBatterPlayerId(state, state.atBat, state.batterIndex[state.atBat]);

export const fieldingTeam = (state: State): Team => (state.atBat === 0 ? 1 : 0);

export const currentPitcher = (state: State): { id: string | null; name: string } => {
  const team = fieldingTeam(state);
  const id = state.rosterPitchers[team]?.[state.activePitcherIdx[team]] ?? null;
  return {
    id,
    name: id ? playerName(state, team, id) : generateRoster(state.teams[team]).pitcher.name,
  };
};

export const battingStat = (state: State, team: Team, id: string): BatterStat =>
  computeBattingStatsFromLogs(team, state.playLog, state.strikeoutLog, state.outLog)[id] ??
  emptyBatterStat();

const counted = (count: number, label: string): string[] =>
  count === 0 ? [] : [count === 1 ? label : `${count} ${label}`];

/** "2-for-3, HR, 2 RBI", or null before the first completed plate appearance. */
export const battingLine = (stat: BatterStat): string | null => {
  const extras = [
    ...counted(stat.homers, "HR"),
    ...counted(stat.triples, "3B"),
    ...counted(stat.doubles, "2B"),
    ...counted(stat.rbi, "RBI"),
    ...counted(stat.walks, "BB"),
    ...counted(stat.strikeouts, "K"),
  ];
  if (stat.atBats === 0 && extras.length === 0) return null;
  return [`${stat.hits}-for-${stat.atBats}`, ...extras].join(", ");
};

/** Latest appearance of a pitcher in this game. */
export const pitcherEntry = (state: State, team: Team, id: string | null): PitcherLogEntry | null =>
  state.pitcherGameLog[team]?.filter((entry) => entry.pitcherId === id).at(-1) ?? null;

export const inningsPitched = (outs: number): string => `${Math.floor(outs / 3)}.${outs % 3}`;

export const pitchingLine = (entry: PitcherLogEntry | null): string | null => {
  if (!entry || entry.battersFaced === 0) return null;
  return [
    `${inningsPitched(entry.outsPitched)} IP`,
    `${entry.hitsAllowed} H`,
    `${entry.runsAllowed} R`,
    ...counted(entry.walksAllowed, "BB"),
    `${entry.strikeoutsRecorded} K`,
  ].join(", ");
};

export const ordinal = (n: number): string => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

/** The simulator advances the inning before ending a game that finishes on the third out. */
export const finalInning = (state: State): number =>
  state.gameOver && state.atBat === 0 ? state.inning - 1 : state.inning;
