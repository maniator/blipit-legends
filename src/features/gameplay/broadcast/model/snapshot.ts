import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  resolveEffectiveBatterSide,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import { BATTING_POSITIONS, generateRoster } from "@shared/utils/roster";

import { fnv1a } from "@storage/hash";
import type { TeamWithRoster } from "@storage/types";

import { BASES, DEFENSE, headingTo, HOME, MOUND } from "./field";
import type { BroadcastPlayer, BroadcastSnapshot, PlayerRole, Vec3 } from "./types";

const LOG_WINDOW = 24;
const TEAM_PALETTE = [
  "#244469",
  "#803938",
  "#276055",
  "#554878",
  "#986023",
  "#2e637f",
  "#434b4d",
  "#924c63",
  "#305f37",
  "#834f2d",
  "#314071",
  "#6f343e",
];

const hashNumber = (id: string): number => parseInt(fnv1a(id), 16);

interface PlayerDetails {
  id: string;
  team: 0 | 1;
  role: PlayerRole;
  position: Vec3;
  facing: Vec3;
  slot?: string;
  base?: number;
  batterHandedness?: "R" | "L";
}

/** The existing game has no configured uniform colors. Use a stable team-ID palette. */
function colorsFor(teams: [string, string]): [string, string] {
  const colors = teams.map((id) => TEAM_PALETTE[hashNumber(id) % TEAM_PALETTE.length]) as [
    string,
    string,
  ];
  return colors[0] === colors[1] ? ["#cad0d4", colors[1]] : colors;
}

function makePlayers(state: State, customTeams: readonly TeamWithRoster[]): BroadcastPlayer[] {
  const batting = state.atBat;
  const fielding = (1 - batting) as 0 | 1;
  const rosters = state.teams.map(generateRoster);
  const colors = colorsFor(state.teams);
  const customRosters = state.teams.map((teamId) => {
    const roster = customTeams.find((team) => team.id === teamId)?.roster;
    return [...(roster?.lineup ?? []), ...(roster?.bench ?? []), ...(roster?.pitchers ?? [])];
  });
  const makePlayer = ({
    id,
    team,
    role,
    position,
    facing,
    slot,
    base,
    batterHandedness,
  }: PlayerDetails): BroadcastPlayer => {
    const generated = [...rosters[team].batters, rosters[team].pitcher].find((p) => p.id === id);
    const override = state.playerOverrides[team]?.[id];
    const custom = customRosters[team].find((p) => p.id === id);
    const jersey = custom?.jerseyNumber;
    const handedness = resolvePitcherHandedness(
      state.handednessByTeam[team]?.[id] ?? override?.handedness ?? custom?.handedness,
      id,
    );
    return {
      id,
      team,
      role,
      position,
      slot,
      base,
      heading: headingTo(position, facing),
      color: colors[team],
      name: override?.nickname?.trim() || custom?.name || generated?.name || "Player",
      number: typeof jersey === "number" && Number.isFinite(jersey) ? jersey : hashNumber(id) % 100,
      handedness: batterHandedness ?? handedness,
    };
  };

  const lineup = (team: 0 | 1): string[] =>
    state.lineupOrder[team].length > 0
      ? state.lineupOrder[team]
      : rosters[team].batters.map((p) => p.id);

  const pitcherId =
    state.rosterPitchers[fielding][state.activePitcherIdx[fielding]] ??
    rosters[fielding].pitcher.id;
  const pitcher = makePlayer({
    id: pitcherId,
    team: fielding,
    role: "pitcher",
    position: [...MOUND],
    facing: HOME,
    slot: "P",
  });

  const battingLineup = lineup(batting);
  const batterId =
    battingLineup[state.batterIndex[batting]] ??
    rosters[batting].batters[state.batterIndex[batting] % 9].id;
  const batterSide = resolveEffectiveBatterSide(
    resolvePlayerHandedness(
      state.handednessByTeam[batting]?.[batterId] ??
        state.playerOverrides[batting]?.[batterId]?.handedness,
      batterId,
    ),
    pitcher.handedness,
  );
  // Facing the pitcher, a right-handed batter stands on the negative-X side of home.
  const batterPos: Vec3 = [batterSide === "R" ? -0.96 : 0.96, 0, 0.04];
  const batter = makePlayer({
    id: batterId,
    team: batting,
    role: "batter",
    position: batterPos,
    facing: MOUND,
    base: 0,
    batterHandedness: batterSide,
  });

  const fieldLineup = lineup(fielding);
  const candidates = fieldLineup.map((id, index) => ({
    id,
    slot:
      state.lineupPositions[fielding]?.[index] ||
      state.playerOverrides[fielding]?.[id]?.position ||
      rosters[fielding].batters.find((p) => p.id === id)?.position ||
      BATTING_POSITIONS[index],
  }));
  const assigned = new Map<string, string>();
  const used = new Set([pitcherId]);
  for (const { id, slot } of candidates) {
    if (slot in DEFENSE && !assigned.has(slot) && !used.has(id)) {
      assigned.set(slot, id);
      used.add(id);
    }
  }
  const fielders = Object.entries(DEFENSE).flatMap(([slot, point]) => {
    // Invalid or legacy slot assignments are resolved deterministically from available players.
    // Never put the DH on defense if the actual eight assigned fielders are present.
    const id = assigned.get(slot) ?? fieldLineup.find((pid) => !used.has(pid));
    if (!id) return [];
    used.add(id);
    const position: Vec3 = [...point];
    if (state.defensiveShift && slot !== "C") position[0] += batterSide === "R" ? -5 : 5;
    return [
      makePlayer({
        id,
        team: fielding,
        role: slot === "C" ? "catcher" : "fielder",
        position,
        facing: slot === "C" ? MOUND : HOME,
        slot,
      }),
    ];
  });

  const runners = state.baseLayout.flatMap((occupied, index) => {
    if (!occupied) return [];
    // Some legacy states and bunt outcomes contain occupancy without identity.
    const id = state.baseRunnerIds[index] ?? `${state.teams[batting]}:unknown-runner:${index + 1}`;
    return [
      makePlayer({
        id,
        team: batting,
        role: "runner",
        base: index + 1,
        position: [...BASES[index + 1]],
        facing: BASES[index + 2],
      }),
    ];
  });
  const umpire: BroadcastPlayer = {
    id: "broadcast:plate-umpire",
    name: "Plate umpire",
    number: 0,
    team: fielding,
    color: "#20262c",
    role: "umpire",
    position: [0, 0, -2.6],
    heading: 0,
    handedness: "R",
  };
  return [pitcher, batter, ...fielders, ...runners, umpire];
}

/** Read-only snapshot. Never calls the game's PRNG or retains a mutable simulation collection. */
export function createBroadcastSnapshot(
  state: State & { log: string[] },
  customTeams: readonly TeamWithRoster[] = [],
): BroadcastSnapshot {
  return {
    gameId: state.gameInstanceId,
    teams: [...state.teams],
    teamLabels: [...state.teamLabels],
    pitchKey: state.pitchKey ?? 0,
    inning: state.inning,
    atBat: state.atBat,
    outs: state.outs,
    strikes: state.strikes,
    balls: state.balls,
    score: [...state.score],
    gameOver: state.gameOver,
    defensiveShift: state.defensiveShift,
    players: makePlayers(state, customTeams),
    log: state.log.slice(0, LOG_WINDOW),
    logCount: state.log.length,
    playCount: state.playLog.length,
    latestHit: state.playLog.length ? { ...state.playLog[state.playLog.length - 1] } : undefined,
  };
}
