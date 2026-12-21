import { benchSpot } from "@feat/broadcast/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import { throwingHand } from "./cast";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";
import type { ActorRole, ShotKind } from "./types";

const SEATS = 6;

/** Cameras low enough, and turned far enough round, to look into a dugout. */
const LOOKS_IN = new Set<ShotKind>([
  "dugout",
  "batter_close",
  "player_close",
  "first_base_side",
  "third_base_side",
  "mound_visit",
]);

/**
 * Fills the batting side's dugout with teammates who are not on the field, for as long as a
 * camera may see it. Nobody is animated where no camera looks. Someone still on the way in from
 * the last play takes a seat after this one.
 */
export const fillBench = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  stage: Stage | null,
): void => {
  const state = event.before;
  const visits = draft.shots.filter((shot) => LOOKS_IN.has(shot.kind)).map((shot) => shot.t);
  if (!visits.length) return;
  const from = Math.min(...visits);
  const last = Math.max(...visits);
  const until = Math.min(...draft.shots.map((s) => s.t).filter((t) => t > last), last + 6);
  const happy = event.kind === "pitch" && event.runs > 0 && last > draft.revealAt;
  const team = state.atBat;
  const busy = new Set([...draft.actors.values()].map(({ track }) => track.playerId));
  stage?.players.forEach(({ role, playerId }) => role.startsWith("bench_") || busy.add(playerId));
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
    if (happy) actor.play("celebrate", draft.revealAt + 0.2 * i, "celebrate");
    actor.track.visible = [from, until];
  });
};
