import { benchSpot } from "@feat/broadcast/field/geometry";
import type { State } from "@feat/gameplay/context/index";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import { throwingHand } from "./cast";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";
import type { ActorRole, Shot } from "./types";

const SEATS = 6;
const STANDING = 2;
/** Longest anyone stays drawn after the last picture that shows them. */
const LINGER = 6;

const AWAY = 0;
const HOME = 1;

/** Whose dugout a picture shows, if any. Home uses the first-base side. */
const seenIn = ({ kind }: Shot, batting: 0 | 1): readonly (0 | 1)[] => {
  if (kind === "dugout") return [batting];
  if (kind === "first_base_side") return [AWAY];
  if (kind === "third_base_side") return [HOME];
  return kind === "batter_close" || kind === "player_close" ? [AWAY, HOME] : [];
};

/** Teammates with nothing to do now: hitters waiting their turn, or the reserves. */
const waitingFor = (state: State, team: 0 | 1, busy: Set<string | null>): (string | null)[] => {
  const known =
    team === state.atBat
      ? Array.from({ length: 9 }, (_, i) => resolveBatterPlayerId(state, team, i))
      : (state.rosterBench?.[team] ?? []);
  const free = known.filter((id) => id !== null && !busy.has(id));
  // Relievers and coaches the simulator doesn't name make up the numbers.
  return [...free, ...Array<null>(SEATS).fill(null)].slice(0, SEATS);
};

/**
 * Fills the dugouts with teammates who are not on the field, for as long as a camera may see
 * them. Nobody is animated where no camera looks. Someone still on the way in from the last play
 * takes a seat after this one.
 */
export const fillBench = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  stage: Stage | null,
): void => {
  const { before } = event;
  const shots = [...draft.shots].sort((a, b) => a.t - b.t);
  const busy = new Set([...draft.actors.values()].map(({ track }) => track.playerId));
  stage?.players.forEach(({ role, playerId }) => role.startsWith("bench_") || busy.add(playerId));

  for (const team of [AWAY, HOME] as const) {
    const visits = shots.filter((shot) => seenIn(shot, before.atBat).includes(team));
    if (!visits.length) continue;
    const from = visits[0].t;
    const last = visits[visits.length - 1].t;
    const until = Math.min(shots.find(({ t }) => t > last)?.t ?? Infinity, last + LINGER);
    const happy =
      team === event.battingTeam &&
      event.kind === "pitch" &&
      event.runs > 0 &&
      last > draft.revealAt;
    waitingFor(before, team, busy).forEach((playerId, i) => {
      const standing = i >= SEATS - STANDING;
      const actor = draft.add({
        role: `bench_${team * SEATS + i}` as ActorRole,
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
  }
};
