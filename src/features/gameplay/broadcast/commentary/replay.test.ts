import {
  SPEED_BROADCAST_NORMAL,
  SPEED_NORMAL,
} from "@feat/gameplay/components/GameControls/constants";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import reducer from "@feat/gameplay/context/reducer";
import { observeReduction } from "@feat/gameplay/context/simulationEvents";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";

/** Exercise the actual pitch and scoring pipeline. The written play-by-play
 * is thrown away, so the only input available to either booth is the event. */
it.each([2, 271828, 1000000])(
  "calls a complete game in both modes without consuming seed %d",
  (seed) => {
    restoreRng(seed);
    const reduce = reducer(() => {});
    let game: ReturnType<typeof observeReduction> = {
      state: createFreshGameState(["ct_away", "ct_home"], ["Owls", "Foxes"]),
      sequence: 0,
      latestEvent: null,
    };
    let calls = 0;
    let analyses = 0;
    let silence = 0;
    let final = "";
    for (let pitch = 0; pitch < 2000 && !game.state.gameOver; pitch++) {
      resolvePitch({
        currentState: game.state,
        effectiveStrategy: "balanced",
        onePitchMod: null,
        dispatch(action) {
          game = observeReduction(reduce, game, action);
          const event = game.latestEvent!;
          const rng = getRngState();
          const classic = buildCommentary([event], { speed: SPEED_NORMAL });
          const broadcast = buildCommentary([event], { speed: SPEED_BROADCAST_NORMAL });
          expect(getRngState()).toBe(rng);
          expect(broadcast?.call).toBe(classic?.call);
          expect(broadcast?.analysis).toBe(classic?.analysis);
          if (!broadcast) {
            silence++;
            return;
          }
          expect(broadcast.call).not.toMatch(/undefined|ct_|NaN|\[object Object\]/);
          if (broadcast.analysis) analyses++;
          calls++;
          if (event.after.gameOver) final = broadcast.call;
        },
      });
    }
    expect(game.state.gameOver).toBe(true);
    expect(final).toContain(game.state.score[0] > game.state.score[1] ? "Owls" : "Foxes");
    expect(calls).toBeGreaterThan(50);
    expect(analyses).toBeGreaterThan(10);
    expect(analyses).toBeLessThan(calls / 2);
    expect(silence).toBeGreaterThan(10);
  },
);
