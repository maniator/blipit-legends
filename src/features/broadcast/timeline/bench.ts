import { benchSpot } from "@feat/broadcast/field/geometry";
import type { State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import { throwingHand } from "./cast";
import type { ScriptDraft } from "./scriptDraft";
import type { ActorRole } from "./types";

const SEATS = 6;

/**
 * Fills the batting side's dugout with teammates who are not on the field, for as long as a
 * dugout shot is on the air. Nobody is animated where no camera looks.
 */
export const fillBench = (draft: ScriptDraft, state: State): void => {
  const index = draft.shots.findIndex((shot) => shot.kind === "dugout");
  if (index < 0) return;
  const from = draft.shots[index].t;
  const until = draft.shots.find((shot) => shot.t > from)?.t ?? from + 6;
  const team = state.atBat;
  const busy = new Set([...draft.actors.values()].map(({ track }) => track.playerId));
  const waiting = Array.from({ length: 9 }, (_, i) => resolveBatterPlayerId(state, team, i)).filter(
    (id) => !busy.has(id),
  );
  waiting.slice(0, SEATS).forEach((playerId, i) => {
    const standing = i >= SEATS - 2;
    const actor = draft.add({
      role: `bench_${i}` as ActorRole,
      team,
      playerId,
      ...benchSpot(team, { seat: standing ? i * 1.3 - 5.2 : i - 1.5, standing }),
      side: throwingHand(playerId, "RF"),
      equipment: { glove: "none", head: "cap" },
      idle: standing ? "stand" : "sit_bench",
    });
    actor.track.visible = [from, until];
  });
};
