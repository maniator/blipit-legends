import type { State } from "@feat/gameplay/context/index";
import { generateRoster } from "@shared/utils/roster";

import { playerName } from "../gameFacts";
import { lineupNames, positionOf } from "./breakGraphics";
import { careerGraphic } from "./buildGraphics";
import type { CareerBook } from "./careerBook";
import type { BoardPlayer, BroadcastGraphic } from "./graphic";

/** No pitch has been thrown, so a game resumed from a save never opens again. */
const untouched = (state: State): boolean =>
  state.inning === 1 &&
  state.atBat === 0 &&
  !state.gameOver &&
  state.outs + state.balls + state.strikes === 0 &&
  state.batterIndex.every((slot) => slot === 0) &&
  state.pitcherPitchCount.every((count) => count === 0) &&
  state.playLog.length === 0;

const starter = (state: State, team: 0 | 1, careers: CareerBook): BoardPlayer => {
  const id = state.rosterPitchers[team]?.[state.activePitcherIdx[team]] ?? null;
  const name = id ? playerName(state, team, id) : generateRoster(state.teams[team]).pitcher.name;
  return {
    lead: state.teamLabels[team],
    name,
    note: (id && careers.pitchers[id]) || null,
  };
};

const lineupGraphic = (state: State, team: 0 | 1): BroadcastGraphic => ({
  id: `${state.gameInstanceId ?? ""}-lineup-${team}`,
  kind: "lineup",
  team,
  title: "Lineup",
  detail: null,
  people: [],
  board: {
    type: "lineup",
    players: lineupNames(state, team).map((name, slot) => ({
      lead: `${slot + 1}`,
      name,
      note: positionOf(state, team, slot) || null,
    })),
  },
  hold: 5.5,
  weight: 0,
});

/** What opens a telecast: the matchup and starting pitchers, both lineups, the first hitter. */
export const openingGraphics = (state: State, careers: CareerBook): BroadcastGraphic[] => {
  if (!untouched(state)) return [];
  const id = state.gameInstanceId ?? "";
  const career = careerGraphic(state, { id, careers });
  return [
    {
      id: `${id}-title`,
      kind: "title",
      team: null,
      title: `${state.teamLabels[0]} at ${state.teamLabels[1]}`,
      detail: `${state.teamLabels[0]} at ${state.teamLabels[1]}. Starting pitchers`,
      people: [],
      board: { type: "teams", teams: [starter(state, 0, careers), starter(state, 1, careers)] },
      hold: 6,
      weight: 2,
    },
    lineupGraphic(state, 0),
    lineupGraphic(state, 1),
    ...(career ? [career] : []),
  ];
};
