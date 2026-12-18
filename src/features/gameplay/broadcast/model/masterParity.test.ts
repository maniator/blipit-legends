import type { GameAction, State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import reducer from "@feat/gameplay/context/reducer";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { generateRoster } from "@shared/utils/roster";
import { expect, it } from "vitest";

import { fnv1a } from "@storage/hash";
function canonical(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(canonical);
  if (x && typeof x === "object")
    return Object.fromEntries(
      Object.entries(x)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return x;
}
function sim(seed: number) {
  restoreRng(seed);
  let game: State = {
    ...createFreshGameState(["Visitors", "Locals"]),
    gameInstanceId: "parity-probe",
  };
  const log: string[] = [];
  const reduce = reducer((a) => {
    if (a.type === "log") log.push(a.payload);
  });
  const dispatch = (action: GameAction) => {
    game = reduce(game, action);
  };
  const rosters = game.teams.map(generateRoster);
  dispatch({
    type: "setTeams",
    payload: {
      teams: game.teams,
      teamLabels: game.teamLabels,
      lineupOrder: rosters.map((r) => r.batters.map((p) => p.id)),
      rosterPitchers: rosters.map((r) => [r.pitcher.id, r.pitcher.id + "_relief"]),
      rosterBench: rosters.map((r) => [r.batters[0].id + "_bench"]),
      playerOverrides: rosters.map((r) =>
        Object.fromEntries(
          [...r.batters, r.pitcher].map((p, i) => [
            p.id,
            {
              nickname: p.name,
              position: p.position,
              handedness: i % 3 === 0 ? "L" : i % 3 === 1 ? "R" : "S",
            },
          ]),
        ),
      ),
    },
  });
  let ticks = 0;
  while (!game.gameOver && ++ticks < 2000) {
    if (game.pitchKey % 23 === 0)
      dispatch({ type: "set_defensive_shift", payload: !game.defensiveShift });
    if (game.inning >= 6 && game.activePitcherIdx[(1 - game.atBat) as 0 | 1] === 0)
      dispatch({
        type: "make_substitution",
        payload: { teamIdx: 1 - game.atBat, kind: "pitcher", pitcherIdx: 1 },
      });
    if (
      game.inning >= 7 &&
      game.rosterBench[game.atBat].length &&
      !game.substitutedOut[game.atBat].length
    )
      dispatch({
        type: "make_substitution",
        payload: {
          teamIdx: game.atBat,
          kind: "batter",
          lineupIdx: 0,
          benchPlayerId: game.rosterBench[game.atBat][0],
        },
      });
    if (game.pitchKey % 13 === 0 && game.baseLayout[0] && !game.baseLayout[1] && game.outs < 2)
      dispatch({ type: "steal_attempt", payload: { successPct: 70, base: 0 } });
    else if (game.pitchKey % 21 === 0 && game.baseLayout[1] && game.outs < 2)
      dispatch({ type: "bunt_attempt" });
    else if (game.pitchKey % 51 === 0 && !game.baseLayout[0] && game.outs === 2)
      dispatch({ type: "intentional_walk" });
    else
      resolvePitch({
        currentState: game,
        effectiveStrategy: "balanced",
        onePitchMod: null,
        dispatch,
      });
  }
  expect(game.gameOver).toBe(true);
  return {
    seed,
    score: game.score,
    pitches: game.pitchKey,
    logCount: log.length,
    rng: getRngState(),
    fingerprint: fnv1a(JSON.stringify(canonical({ game, log, rng: getRngState() }))),
  };
}
// Captured from untouched master in an isolated git archive, before typed event changes.
it("preserves pre-feature master fingerprints, including manager decisions and exact canonical narration", () => {
  expect([2, 271828, 1000000].map(sim)).toEqual([
    {
      seed: 2,
      score: [4, 0],
      pitches: 224,
      logCount: 293,
      rng: 1467084216215,
      fingerprint: "3324dd60",
    },
    {
      seed: 271828,
      score: [5, 2],
      pitches: 234,
      logCount: 310,
      rng: 1523863028244,
      fingerprint: "5d595a8f",
    },
    {
      seed: 1000000,
      score: [3, 4],
      pitches: 266,
      logCount: 336,
      rng: 1664894324017,
      fingerprint: "7745f6a6",
    },
  ]);
});
