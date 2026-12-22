import { benchSpot } from "@feat/broadcast/field/geometry";
import type { MotionName } from "@feat/broadcast/motion/types";
import type { State } from "@feat/gameplay/context/index";
import type {
  PitchEvent,
  PlayEvent,
  StealEvent,
  SubstitutionEvent,
} from "@feat/gameplay/context/playEvents";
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
const seenIn = ({ kind, focus }: Shot, batting: 0 | 1): readonly (0 | 1)[] => {
  if (kind === "dugout") return [batting];
  if ((kind === "gathering" || kind === "greeting") && Math.abs(focus?.[0] ?? 0) > 5)
    return [focus![0] < 0 ? AWAY : HOME];
  if (kind === "first_base_side") return [AWAY];
  if (kind === "third_base_side") return [HOME];
  return kind === "batter_close" || kind === "face_close" || kind === "player_close"
    ? [AWAY, HOME]
    : [];
};

/** Teammates with nothing to do now: hitters waiting their turn, or the reserves. */
export const waitingFor = (state: State, team: 0 | 1, busy: Set<string | null>): string[] => {
  const known =
    team === state.atBat
      ? Array.from({ length: 9 }, (_, i) => resolveBatterPlayerId(state, team, i))
      : (state.rosterBench?.[team] ?? []);
  return known.filter((id): id is string => id !== null && !busy.has(id));
};

/**
 * Who sits where. Anyone seated in the last play keeps the place. Relievers and coaches the
 * simulator doesn't name make up the numbers.
 */
const seatPlan = (waiting: string[], team: 0 | 1, stage: Stage | null): (string | null)[] => {
  const before = Array.from(
    { length: SEATS },
    (_, i) => stage?.players.find(({ role }) => role === `bench_${team * SEATS + i}`)?.playerId,
  );
  const seated = before.map((id) => (id && waiting.includes(id) ? id : null));
  const standing = waiting.filter((id) => !seated.includes(id));
  return seated.map((id) => id ?? standing.shift() ?? null);
};

export const seatSpot = (team: 0 | 1, i: number): ReturnType<typeof benchSpot> => {
  const standing = i >= SEATS - STANDING;
  return benchSpot(team, { seat: standing ? i * 1.3 - 5.2 : i - 1.5, standing });
};
export const seatIdle = (i: number): MotionName => (i >= SEATS - STANDING ? "stand" : "sit_bench");

/** Who is on the bench in this play, by seat, whether or not they get up during it. */
export const seatsFor = (
  draft: ScriptDraft,
  event: PlayEvent,
  { team, stage }: { team: 0 | 1; stage: Stage | null },
): (string | null)[] => {
  const busy = new Set(
    [...draft.actors.values()]
      .filter(({ track }) => !/^(mate|bench)_/.test(track.role))
      .map(({ track }) => track.playerId),
  );
  stage?.players.forEach(({ role, playerId }) => role.startsWith("bench_") || busy.add(playerId));
  if (event.kind === "pinch_hitter") busy.add(event.inId).add(event.outId);
  return seatPlan(waitingFor(event.before, team, busy), team, stage);
};

/**
 * Fills the dugouts with teammates who are not on the field, for as long as a camera may see
 * them. Nobody is animated where no camera looks. Someone still on the way in from the last play
 * takes a seat after this one.
 */
export const fillBench = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent | SubstitutionEvent,
  stage: Stage | null,
): void => {
  const { before } = event;
  const shots = [...draft.shots].sort((a, b) => a.t - b.t);
  const mates = new Map(
    [...draft.actors.values()]
      .filter(({ track }) => track.role.startsWith("mate_"))
      .map((mate) => [mate.track.playerId, mate]),
  );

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
    seatsFor(draft, event, { team, stage }).forEach((playerId, i) => {
      const mate = playerId ? mates.get(playerId) : undefined;
      if (mate) {
        // Sits here until it is time to run out and celebrate.
        mate.track.visible = [Math.min(from, mate.track.visible[0]), mate.track.visible[1]];
        return;
      }
      const actor = draft.add({
        role: `bench_${team * SEATS + i}` as ActorRole,
        team,
        playerId,
        ...seatSpot(team, i),
        side: throwingHand(playerId, "RF"),
        equipment: { glove: "none", head: "cap" },
        idle: seatIdle(i),
      });
      if (happy) actor.play("celebrate", draft.revealAt + 0.2 * i, "celebrate");
      actor.track.visible = [from, until];
    });
  }
};
