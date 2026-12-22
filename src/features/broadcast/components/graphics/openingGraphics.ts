import type { PregameBoard } from "@feat/broadcast/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import { generateRoster } from "@shared/utils/roster";

import { playerName } from "../gameFacts";
import { lineupNames, positionOf } from "./breakGraphics";
import type { CareerBook } from "./careerBook";
import type { BoardPlayer, BroadcastGraphic } from "./graphic";

const starter = (state: State, team: 0 | 1, careers: CareerBook): BoardPlayer => {
  const id = state.rosterPitchers[team]?.[state.activePitcherIdx[team]] ?? null;
  const name = id ? playerName(state, team, id) : generateRoster(state.teams[team]).pitcher.name;
  return {
    lead: state.teamLabels[team],
    name,
    note: (id && careers.pitchers[id]) || null,
  };
};

const lineupGraphic = (
  state: State,
  { team, page }: { team: 0 | 1; page: number | null },
): BroadcastGraphic => ({
  id: `${state.gameInstanceId ?? ""}-lineup-${team}`,
  kind: "lineup",
  team,
  title: "Lineup",
  detail: null,
  people: [],
  board: {
    type: "lineup",
    reading: page,
    players: lineupNames(state, team).map((name, slot) => ({
      lead: `${slot + 1}`,
      name,
      note: positionOf(state, team, slot) || null,
    })),
  },
  hold: Infinity,
  weight: 0,
});

/** The introductions before the first pitch. They turn over with the announcers, not by a clock. */
export const pregameGraphic = (
  state: State,
  { board, careers }: { board: PregameBoard; careers: CareerBook },
): BroadcastGraphic => {
  if (board.kind === "lineup") return lineupGraphic(state, board);
  const matchup = `${state.teamLabels[0]} at ${state.teamLabels[1]}`;
  return {
    id: `${state.gameInstanceId ?? ""}-title`,
    kind: "title",
    team: null,
    title: matchup,
    detail: `${matchup}. Starting pitchers`,
    people: [],
    board: { type: "teams", teams: [starter(state, 0, careers), starter(state, 1, careers)] },
    hold: Infinity,
    weight: 2,
  };
};
