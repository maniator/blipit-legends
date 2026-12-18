import { customTeamToAbbreviation } from "@feat/customTeams/adapters/customTeamAdapter";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  resolveConfiguredGameMatchup,
  resolveGameLineup,
  resolveGameMatchup,
  resolveGamePitcherId,
  resolveGamePlayer,
  resolveGameSlotPosition,
  resolveGameThrowingSide,
} from "@feat/gameplay/context/rosterSelectors";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";
import { getSubstitutionRole } from "@feat/gameplay/context/substitutionRole";
import { BATTING_POSITIONS } from "@shared/utils/roster";

import { fnv1a } from "@storage/hash";
import type { TeamWithRoster } from "@storage/types";

import { BASES, DEFENSE, headingTo, HOME, MOUND } from "./field";
import { deriveBroadcastPlay } from "./play";
import { runnerDestinations } from "./running";
import { coaches, inHole, onDeck, railCoach } from "./sideline";
import type { BroadcastPlayer, BroadcastSnapshot, PlayerRole, Vec3 } from "./types";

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
  effectiveHandedness?: "R" | "L";
}

/** The existing game has no configured uniform colors. Use a stable team-ID palette. */
function colorsFor(teams: [string, string]): [string, string] {
  const colors = teams.map((id) => TEAM_PALETTE[hashNumber(id) % TEAM_PALETTE.length]) as [
    string,
    string,
  ];
  return colors[0] === colors[1] ? ["#cad0d4", colors[1]] : colors;
}

function makePlayers(
  state: State,
  customTeams: readonly TeamWithRoster[],
  prior?: BroadcastSnapshot,
) {
  const batting = state.atBat;
  const fielding = (1 - batting) as 0 | 1;
  const colors = colorsFor(state.teams);
  const teamDocs = state.teams.map((id) => customTeams.find((team) => team.id === id));
  const makePlayer = ({
    id,
    team,
    role,
    position,
    facing,
    slot,
    base,
    effectiveHandedness,
  }: PlayerDetails): BroadcastPlayer => {
    const metadata = resolveGamePlayer(state, team, id, teamDocs[team]);
    const jersey = metadata.jerseyNumber;
    const handedness = resolveGameThrowingSide(state, team, id);
    return {
      id,
      team,
      role,
      position,
      slot,
      base,
      heading: headingTo(position, facing),
      color: colors[team],
      name: metadata.name || "Player",
      number: typeof jersey === "number" && Number.isFinite(jersey) ? jersey : hashNumber(id) % 100,
      handedness: effectiveHandedness ?? handedness,
    };
  };

  const matchup = resolveGameMatchup(state);
  const pitcherId = matchup.pitcherId;
  const pitcher = makePlayer({
    id: pitcherId,
    team: fielding,
    role: "pitcher",
    position: [...MOUND],
    facing: HOME,
    slot: "P",
    effectiveHandedness: matchup.pitcherHandedness,
  });

  const batterId = matchup.batterId;
  const batterSide = matchup.effectiveBatterSide;
  // Right-handed hitters stand on the third-base side of the plate.
  const batterPos: Vec3 = [batterSide === "R" ? 0.87 : -0.87, 0, -0.03];
  const batter = makePlayer({
    id: batterId,
    team: batting,
    role: "batter",
    position: batterPos,
    facing: [0, 0, batterPos[2]],
    base: 0,
    effectiveHandedness: batterSide,
  });

  const fieldLineup = resolveGameLineup(state, fielding);
  const candidates = fieldLineup.map((id, index) => ({
    id,
    slot:
      resolveGameSlotPosition(state, fielding, index, teamDocs[fielding]) ??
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
    const id =
      assigned.get(slot) ??
      candidates.find((candidate) => candidate.slot !== "DH" && !used.has(candidate.id))?.id;
    if (!id) return [];
    used.add(id);
    const position: Vec3 = [...point];
    if (state.defensiveShift && slot !== "C") position[0] += batterSide === "R" ? 5 : -5;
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
    const knownId = state.baseRunnerIds?.[index];
    const id = knownId ?? `${state.teams[batting]}:unknown-runner:${index + 1}`;
    return [
      {
        ...makePlayer({
          id,
          team: batting,
          role: "runner",
          base: index + 1,
          position: [...BASES[index + 1]],
          facing: BASES[index + 2],
        }),
        // An anonymous occupied slot is not a fabricated player. Keep its
        // neutral metadata independent of which base it occupies.
        ...(knownId == null
          ? {
              anonymousRunner: true as const,
              name: "Unknown runner",
              number: 0,
              handedness: "R" as const,
            }
          : {}),
      },
    ];
  });
  const umpire: BroadcastPlayer = {
    id: "broadcast:plate-umpire",
    name: "Plate umpire",
    number: 0,
    team: fielding,
    color: "#20262c",
    role: "umpire",
    // Work in the slot between the batter and the catcher's inside shoulder.
    position: [batterSide === "R" ? 0.32 : -0.32, 0, -2.32],
    heading: 0,
    handedness: "R",
  };
  const players = [pitcher, batter, ...fielders, ...runners, umpire];
  if (state.gameOver) {
    if (state.score[0] === state.score[1]) return { players };
    const winner = state.score[0] > state.score[1] ? 0 : 1;
    // A third out can roll the state into the next half before gameOver.
    // Keep the battery and infield assignments which actually finished it.
    if (prior && prior.atBat !== winner) {
      const infield = ["P", "C", "1B", "2B", "3B", "SS"].flatMap((slot) =>
        prior.players.filter((p) => p.team === winner && p.slot === slot),
      );
      if (infield.length >= 2) return { players, victoryLine: infield };
    }
    const lineup = resolveGameLineup(state, winner);
    const active = prior
      ? [...prior.players, ...(prior.sideline ?? [])].filter((p) => p.team === winner)
      : [];
    const hitters = active
      .filter((p) => p.role === "batter" || p.role === "on-deck")
      .map((player) => ({ ...player, role: "runner" as const }));
    const ids = new Set([...lineup, resolveGamePitcherId(state, winner)]);
    const rest = [...ids]
      .filter((id) => !active.some((p) => p.id === id))
      .map((id) =>
        makePlayer({
          id,
          team: winner,
          role: "reserve",
          position: [...MOUND],
          facing: HOME,
        }),
      );
    return { players, victoryLine: [...hitters, ...rest].slice(0, 6) };
  }
  const lineup = resolveGameLineup(state, batting);
  const batterIndex: [number, number] = [...state.batterIndex];
  const sideline = coaches(batting, colors[batting]);
  for (const slot of ["on-deck", "in-hole"] as const) {
    batterIndex[batting] = (batterIndex[batting] + 1) % lineup.length;
    const id = lineup[batterIndex[batting]];
    if (
      !id ||
      players.some((p) => p.team === batting && p.id === id) ||
      sideline.some((p) => p.id === id)
    )
      continue;
    const deck = slot === "on-deck";
    const hitter = makePlayer({
      id,
      team: batting,
      role: deck ? "on-deck" : "reserve",
      slot,
      position: deck ? onDeck(batting) : inHole(batting),
      facing: deck ? MOUND : railCoach(batting),
      effectiveHandedness: resolveConfiguredGameMatchup({ ...state, batterIndex })
        .effectiveBatterSide,
    });
    // The hitter watches the mound over the front shoulder in the circle.
    if (deck) hitter.heading += hitter.handedness === "R" ? -Math.PI / 2 : Math.PI / 2;
    sideline.push(hitter);
  }
  return { players, sideline };
}

/** Project only the authoritative state; no log, RNG, or renderer references. */
function projectSnapshot(
  state: State,
  customTeams: readonly TeamWithRoster[],
  prior?: BroadcastSnapshot,
): BroadcastSnapshot {
  return {
    gameId: state.gameInstanceId,
    teams: [...state.teams],
    teamLabels: [...state.teamLabels],
    teamAbbreviations: [
      customTeamToAbbreviation(state.teams[0], customTeams),
      customTeamToAbbreviation(state.teams[1], customTeams),
    ],
    pitchKey: state.pitchKey ?? 0,
    pitcherPitchCount: state.pitcherPitchCount?.[1 - state.atBat],
    completedHalfPitchCount:
      prior && prior.atBat !== state.atBat ? state.pitcherPitchCount?.[1 - prior.atBat] : undefined,
    inning: state.inning,
    atBat: state.atBat,
    outs: state.outs,
    strikes: state.strikes,
    balls: state.balls,
    score: [...state.score],
    gameOver: state.gameOver,
    defensiveShift: state.defensiveShift,
    ...makePlayers(state, customTeams, prior),
  };
}

/** Typed events are projected from their actual before/after states so batched
 * React updates never pair a real result with a different batter or baserunners. */
export function createBroadcastSnapshot(
  state: State,
  customTeams: readonly TeamWithRoster[] = [],
  event?: SimulationEvent | null,
): BroadcastSnapshot {
  if (!event || event.after.gameInstanceId !== state.gameInstanceId)
    return projectSnapshot(state, customTeams);
  const before = projectSnapshot(event.before, customTeams);
  const snapshot = {
    ...projectSnapshot(state, customTeams, before),
    event: {
      sequence: event.sequence,
      outcome: event.outcome,
      substitutionRole:
        event.outcome.kind === "substitution"
          ? getSubstitutionRole(event.outcome, event.before, event.after)
          : undefined,
      before,
      after: projectSnapshot(event.after, customTeams, before),
    },
  };
  const line = snapshot.victoryLine;
  if (!line?.length) return snapshot;
  const play = deriveBroadcastPlay(before, snapshot);
  if (!play?.walkOff) return snapshot;

  // Use the same scoring paths as the live play. The lead runner ties
  // a one-run deficit, so the *next* scorer would be the winning run.
  const paths = runnerDestinations(play);
  const scorer = before.players
    .filter((p) => p.role === "runner" && paths.get(p.id) === 4)
    .sort((a, b) => (b.base ?? 0) - (a.base ?? 0))[before.score[0] - before.score[1]];
  if (!scorer || scorer.anonymousRunner || line.some((p) => p.id === scorer.id)) return snapshot;

  // The on-deck player approaches from the plate side of the second
  // pair. Keep that route clear of teammates arriving from the dugout.
  const paired = [line[0], scorer, ...line.slice(1, 5)];
  if (paired[2]?.slot === "on-deck" && paired[3]) [paired[2], paired[3]] = [paired[3], paired[2]];
  snapshot.victoryLine = paired;
  snapshot.event.after.victoryLine = paired;
  return snapshot;
}
