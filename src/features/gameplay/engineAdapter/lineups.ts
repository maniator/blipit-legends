import type { State } from "@feat/gameplay/context/gameStateTypes";
import { BATTING_POSITIONS } from "@shared/utils/roster";

import { type Side, SIDES } from "./teams";

type Lineup = Pick<State, "lineupOrder" | "lineupPositions" | "rosterBench">;

const putInOrder = (
  state: State,
  side: Side,
): [order: string[], spots: string[], bench: string[]] => {
  const order = [...new Set(state.lineupOrder[side])];
  const starter = state.rosterPitchers[side][state.activePitcherIdx[side]];
  const bench = [...new Set(state.rosterBench[side])].filter(
    (id) => id !== starter && !order.includes(id),
  );
  const positionOf = (id: string): string => {
    const slot = state.lineupOrder[side].indexOf(id);
    const given = slot < 0 ? undefined : state.lineupPositions[side][slot];
    return given || (state.playerOverrides[side][id]?.position ?? "");
  };

  const spotOf = new Map<string, string>();
  const open = new Set<string>(BATTING_POSITIONS);
  const give = (id: string, spot: string) => {
    spotOf.set(id, spot);
    open.delete(spot);
  };
  // A pitcher who also bats can't field another spot.
  if (starter !== undefined && order.includes(starter)) give(starter, "DH");
  // The bench comes second, so that it never takes the place of someone who bats.
  for (const ids of [order, bench]) {
    for (const id of ids) if (!spotOf.has(id) && open.has(positionOf(id))) give(id, positionOf(id));
    const others = ids.filter((id) => !spotOf.has(id));
    [...open].slice(0, others.length).forEach((spot, i) => give(others[i], spot));
  }

  const everyone = [...order, ...bench];
  const nine = everyone.filter((id) => spotOf.has(id));
  return [nine, nine.map((id) => spotOf.get(id)!), everyone.filter((id) => !spotOf.has(id))];
};

/**
 * The engine needs nine batters who each play their own spot. The team editor sees to that, but
 * older and imported teams can have two shortstops and no catcher. Everybody who can keeps their
 * spot; the others, and then the bench, fill what is open.
 */
export const withNineSpots = (state: State): State => {
  const [away, home] = SIDES.map((side) => putInOrder(state, side));
  const lineups: Lineup = {
    lineupOrder: [away[0], home[0]],
    lineupPositions: [away[1], home[1]],
    rosterBench: [away[2], home[2]],
  };
  return { ...state, ...lineups };
};
