import type { State } from "@feat/gameplay/context/index";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";
import { Hit } from "@shared/constants/hitTypes";

import { battingLine, battingStat, ordinal, playerName, shortName } from "../gameFacts";
import type { BoardPlayer, BroadcastGraphic } from "./graphic";

/** Most innings a line score shows; long games drop the earliest. */
const INNINGS_SHOWN = 9;
const LINEUP_SIZE = 9;

export const positionOf = (state: State, team: 0 | 1, slot: number): string => {
  const id = resolveBatterPlayerId(state, team, slot);
  return state.lineupPositions[team]?.[slot] ?? state.playerOverrides[team]?.[id]?.position ?? "";
};

/** Surnames. Where two in the lineup share one, with as much of the first name as tells them apart. */
export const lineupNames = (state: State, team: 0 | 1): string[] => {
  const size = state.lineupOrder[team].length || LINEUP_SIZE;
  const full = Array.from({ length: size }, (_, slot) =>
    playerName(state, team, resolveBatterPlayerId(state, team, slot)),
  );
  return full.map((name, i) => {
    const surname = shortName(name);
    const first = name.slice(0, name.length - surname.length).trim();
    const namesakes = full.filter((other, j) => j !== i && shortName(other) === surname);
    if (!first || namesakes.length === 0) return surname;
    let letters = 1;
    while (letters < first.length && namesakes.some((n) => n.startsWith(first.slice(0, letters))))
      letters += 1;
    return letters < first.length ? `${first.slice(0, letters)}. ${surname}` : name;
  });
};

/** Runs by inning and totals, going to a break between halves. */
export const inningGraphic = (event: PitchEvent | StealEvent): BroadcastGraphic => {
  const { after, battingTeam: team, inning } = event;
  const hitsBy = (side: 0 | 1, during?: number) =>
    after.playLog.filter(
      (entry) =>
        entry.team === side &&
        entry.event !== Hit.Walk &&
        (during === undefined || entry.inning === during),
    ).length;
  const left = event.moves.filter((move) => typeof move.to === "number").length;
  const first = Math.max(1, inning - INNINGS_SHOWN + 1);
  const innings = Array.from({ length: INNINGS_SHOWN }, (_, i) => first + i);
  const runsBy = (side: 0 | 1) =>
    innings.map((n) =>
      n < inning || (n === inning && side <= team) ? (after.inningRuns[side][n - 1] ?? 0) : null,
    );
  const totals = (side: 0 | 1) => ({ runs: after.score[side], hits: hitsBy(side) });
  const half = team === 0 ? "Middle" : "End";
  const runs = after.inningRuns[team][inning - 1] ?? 0;
  return {
    id: `${event.seq}-inning`,
    kind: "inning",
    team: null,
    title: `${half} of the ${ordinal(inning)}`,
    detail: `${half} of the ${ordinal(inning)}. ${after.teamLabels[team]}: ${runs} R, ${hitsBy(
      team,
      inning,
    )} H, ${left} left on base`,
    people: [],
    board: {
      type: "innings",
      when: `${team === 0 ? "Mid" : "End"} ${inning}`,
      innings,
      runs: [runsBy(0), runsBy(1)],
      totals: [totals(0), totals(1)],
    },
    hold: 7,
    weight: 1,
  };
};

/** The next three hitters of the side coming to bat, with their day so far. */
export const dueUpGraphic = (state: State, seq: number): BroadcastGraphic => {
  const team = state.atBat;
  const names = lineupNames(state, team);
  const players = [0, 1, 2].map((ahead): BoardPlayer => {
    const slot = (state.batterIndex[team] + ahead) % names.length;
    const id = resolveBatterPlayerId(state, team, slot);
    return {
      lead: positionOf(state, team, slot),
      name: names[slot],
      note: battingLine(battingStat(state, team, id)),
    };
  });
  return {
    id: `${seq}-due`,
    kind: "due",
    team,
    title: "Due up",
    detail: null,
    people: [],
    board: { type: "due", players },
    hold: 6,
    weight: 0,
  };
};
