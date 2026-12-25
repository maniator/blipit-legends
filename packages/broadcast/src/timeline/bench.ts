import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { benchSpot, distance } from "@blipit/scene3d/field/geometry";
import { BEHIND_RAIL } from "@blipit/scene3d/motion/clips/railSpot";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole, Shot } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { isSubstitution } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import type { ActorDraft, Placement } from "./actorDraft";
import { chatter } from "./chatter";
import { deliveryOf } from "./delivery";
import { alongBench, isBelow, wayOut } from "./dugoutWay";
import { fortune } from "./moods";
import { offsetBy, routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage, StagePlayer } from "./stage";

type Posture = "sit_bench" | "stand" | "rail_lean";
/** Along the dugout in metres. Never evenly spaced: some sit together, some keep to themselves. */
const PLACES: readonly { along: number; rest: Posture }[] = [
  { along: -2.35, rest: "sit_bench" },
  { along: -1.6, rest: "sit_bench" },
  { along: -0.1, rest: "sit_bench" },
  { along: 0.7, rest: "sit_bench" },
  { along: 2.25, rest: "sit_bench" },
  { along: -3.3, rest: "stand" },
  { along: 1.35, rest: "rail_lean" },
  { along: 2.15, rest: "rail_lean" },
];
const SEATS = PLACES.length;
/** Places people take first, so that a short bench still has someone at the rail. */
const FAVOURITES = [0, 6, 3, 5, 1, 7, 4, 2] as const;
/** At most this many places go to people without a name. */
const NAMELESS = 4;
/** How many different faces there are for players. Nobody may look like a teammate. */
export const PLAYER_FACES = 20;
/** Metres behind the rail at which `benchSpot` puts someone standing. */
const FROM_RAIL = 0.33;
/** Metres anyone may be away from the exact place. */
const LOOSE = 0.09;
/** Longest anyone talks on after the last cut to them. */
const SAY = 6;
/** Seconds after the news before anyone in the dugout chats again. */
const SUNK_IN = 5;

type Seats = (string | null | undefined)[];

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

/**
 * Teammates with nothing to do now: hitters waiting their turn, then reserves, then those who
 * have left the game. Relievers wait in the bullpen.
 */
export const waitingFor = (state: State, team: 0 | 1, busy: Set<string | null>): string[] => {
  const known = [
    // In the field that leaves the designated hitter.
    ...Array.from({ length: 9 }, (_, i) => resolveBatterPlayerId(state, team, i)),
    ...(state.rosterBench?.[team] ?? []),
    ...(state.substitutedOut?.[team] ?? []),
  ];
  return [...new Set(known)].filter((id): id is string => id !== null && !busy.has(id));
};

/** Fewer people than this in a dugout look like nobody is there. */
const COMPANY = 5;

/**
 * Places that people without a name may fill: as many as there are faces left for. A dugout that
 * would be all but empty gets them anyway, and a face twice is the smaller flaw.
 */
const namelessFrom = (state: State, team: 0 | 1, waiting: number): number => {
  const named = new Set([
    ...(state.lineupOrder?.[team] ?? []),
    ...(state.rosterPitchers?.[team] ?? []),
    ...(state.rosterBench?.[team] ?? []),
    ...(state.substitutedOut?.[team] ?? []),
  ]);
  const wanted = Math.max(PLAYER_FACES - named.size, COMPANY - waiting);
  return SEATS - Math.max(0, Math.min(NAMELESS, wanted));
};

/** Metres from a seat within which somebody is still in it. */
const IN_SEAT = 0.6;
/** Someone who is up next can still be sitting there, no longer as one of the bench. */
const isTaken = (stage: Stage | null, seat: GroundPoint): boolean =>
  !!stage?.players.some(
    ({ role, at }) => !role.startsWith("bench_") && distance(at, seat) < IN_SEAT,
  );

/**
 * Who sits where. Anyone seated in the last play keeps the place, and the others go to their
 * usual one if it is free. A team too small to fill the dugout gets people without a name
 * (`null`), and a few places that nobody takes (`undefined`).
 */
const seatPlan = (
  waiting: string[],
  {
    state,
    team,
    stage,
    leaving,
  }: { state: State; team: 0 | 1; stage: Stage | null; leaving: string | null },
): Seats => {
  const before = Array.from(
    { length: SEATS },
    (_, i) => stage?.players.find(({ role }) => role === `bench_${team * SEATS + i}`)?.playerId,
  );
  /** Somebody gets up from here in this play, and nobody sits down on them. */
  const kept = before.map(
    (id, i) =>
      (!!id && (id === leaving || !waiting.includes(id))) || isTaken(stage, seatSpot(team, i).at),
  );
  const seated = before.map((id) => (id && waiting.includes(id) ? id : undefined));
  /** Free, and nobody without a name is sitting there in the picture. */
  const free = (i: number) => seated[i] === undefined && before[i] !== null && !kept[i];
  waitingFor(state, team, new Set()).forEach((id, n) => {
    const usual = FAVOURITES[n % SEATS];
    if (waiting.includes(id) && !seated.includes(id) && free(usual)) seated[usual] = id;
  });
  const standing = waiting.filter((id) => !seated.includes(id));
  for (const place of FAVOURITES) if (free(place)) seated[place] = standing.shift();
  const from = namelessFrom(state, team, waiting.length);
  return seated.map(
    (id, i) => id ?? (kept[i] || (i < from && before[i] !== null) ? undefined : null),
  );
};

/** Which place of their dugout somebody has, or null for anyone who is not on the bench. */
export const seatIn = (role: ActorRole): number | null =>
  role.startsWith("bench_") ? Number(role.slice("bench_".length)) % SEATS : null;

/** How someone in this place passes the time. */
export const seatIdle = (i: number): Posture => PLACES[i].rest;

/** Half of the people sitting down sit the other way round, so no two rows of legs match. */
export const seatSide = (playerId: string | null, team: 0 | 1, i: number): "L" | "R" =>
  seatIdle(i) === "stand"
    ? cosmeticFor(`throws:${playerId ?? "RF"}`).chance(0.2)
      ? "L"
      : "R"
    : cosmeticFor(`sits:${playerId ?? `bench_${team * SEATS + i}`}`).chance(0.5)
      ? "L"
      : "R";

export const seatSpot = (team: 0 | 1, i: number): Placement => {
  const { along, rest } = PLACES[i];
  const loose = cosmeticFor(`place:${team}:${i}`).range(-LOOSE, LOOSE);
  const spot = benchSpot(team, { seat: along + loose, standing: rest !== "sit_bench" });
  if (rest !== "rail_lean") return spot;
  return { ...spot, at: offsetBy(spot.at, spot.yaw, 0, FROM_RAIL - BEHIND_RAIL) };
};

/** Who is on the bench in this play, by seat, whether or not they get up during it. */
export const seatsFor = (
  draft: ScriptDraft,
  event: PlayEvent,
  { team, stage }: { team: 0 | 1; stage: Stage | null },
): Seats => {
  const busy = new Set(
    [...draft.actors.values()]
      .filter(({ track }) => !/^(mate|bench)_/.test(track.role))
      .map(({ track }) => track.playerId),
  );
  stage?.players.forEach(({ role, playerId }) => role.startsWith("bench_") || busy.add(playerId));
  if (isSubstitution(event)) busy.add(event.inId).add(event.outId);
  const state = event.before;
  return seatPlan(waitingFor(state, team, busy), {
    state,
    team,
    stage,
    leaving: event.kind === "pinch_hitter" ? event.inId : null,
  });
};

/** Seconds between two people who come back from the clubhouse. */
const SITS_DOWN = 0.9;
/** Metres from their place at which somebody has not sat down yet. */
const NOT_THERE = 0.6;
/** Where somebody who has a place on the bench still is, or null if that is in it. */
const elsewhere = (
  { players }: Stage,
  { role, playerId, at }: { role: ActorRole; playerId: string | null; at: GroundPoint },
): StagePlayer | "below" | null => {
  const was = players.find((one) => one.role === role && one.playerId === playerId);
  if (!was) return "below";
  return distance(was.at, at) > NOT_THERE ? was : null;
};

/** In through the doorway at the back and along the dugout to their place. */
const takeSeat = (actor: ActorDraft, { seat, t }: { seat: number; t: number }): void => {
  const team = actor.track.team!;
  const { at, yaw } = seatSpot(team, seat);
  const from = actor.where(0).at;
  const via = [
    ...(isBelow(from, team) ? [wayOut(team, actor.track.role)[1]] : []),
    alongBench(at, team),
    at,
  ];
  const t1 = t + routeLength([from, ...via]) / 1.5;
  actor.go({ t0: t, t1, via, yaw, then: seatIdle(seat) });
};

/**
 * Fills the dugouts with teammates who are not on the field, for as long as a camera may see
 * them. Nobody is animated where no camera looks. Someone still on the way in from the last play
 * takes a seat after this one. For somebody in the stands, who can look at any time, `throughout` is
 * how long the play lasts.
 */
export const fillBench = (
  draft: ScriptDraft,
  event: PlayEvent,
  {
    stage,
    seconds,
    fromStands = false,
  }: { stage: Stage | null; seconds: number; fromStands?: boolean },
): void => {
  const shots = [...draft.shots].sort((a, b) => a.t - b.t);
  const mates = new Map(
    [...draft.actors.values()]
      .filter(({ track }) => track.role.startsWith("mate_"))
      .map((mate) => [mate.track.playerId, mate]),
  );

  const pitcher = draft.actors.get("P");
  for (const team of [AWAY, HOME] as const) {
    const always = fromStands;
    const visits = shots.filter((shot) => seenIn(shot, event.before.atBat).includes(team));
    if (!visits.length && !always) continue;
    const last = visits[visits.length - 1]?.t ?? 0;
    const next = shots.find(({ t }) => t > last)?.t ?? Infinity;
    const [from, until] = always ? [0, Infinity] : [visits[0].t, next];
    const happy =
      team === event.battingTeam &&
      event.kind === "pitch" &&
      event.runs > 0 &&
      (always || last > draft.revealAt);
    // The last picture may have been of this bench, and may go on here.
    const goesOn = stage?.players.some((p) => p.team === team && p.role.startsWith("bench_"));
    const follow = always || (from <= 0 && goesOn) ? stage : null;
    let comers = 0;
    // Nobody comes out by the doorway while the others are still going in by it.
    const free = Math.max(
      0,
      ...[...draft.actors.values()]
        .filter(({ track }) => track.team === team && /^(exit|coach_off)_/.test(track.role))
        .map(({ track }) => track.visible[1])
        .filter(Number.isFinite),
    );
    const row = seatsFor(draft, event, { team, stage }).map((playerId, i): ActorDraft | null => {
      if (playerId === undefined) return null;
      const mate = playerId ? mates.get(playerId) : undefined;
      if (mate) {
        // Sits here until it is time to run out and celebrate. Whoever was still in the clubhouse
        // is not here all at once: that would show, and tell what is about to happen.
        const inside = follow && !follow.players.some((one) => one.playerId === playerId);
        const [since, gone] = mate.track.visible;
        if (!inside) mate.track.visible = [Math.min(from, since), gone];
        return null;
      }
      const role = `bench_${team * SEATS + i}` as ActorRole;
      const seat = seatSpot(team, i);
      const was = follow ? elsewhere(follow, { role, playerId, at: seat.at }) : null;
      const start = was === "below" ? { at: wayOut(team, role)[0], yaw: seat.yaw } : was;
      const actor = draft.add({
        role,
        team,
        playerId,
        at: start?.at ?? seat.at,
        yaw: start?.yaw ?? seat.yaw,
        side: seatSide(playerId, team, i),
        equipment: { glove: "none", head: "cap" },
        idle: start ? "stand" : seatIdle(i),
      });
      actor.track.visible = [from, until];
      if (start) {
        takeSeat(actor, {
          seat: i,
          t: isBelow(start.at, team) ? free + SITS_DOWN * (1 + comers) : 0,
        });
        comers += 1;
        return null;
      }
      return actor;
    });
    const sets = pitcher ? (deliveryOf(pitcher.track)?.set ?? draft.revealAt) : draft.revealAt;
    const hurt =
      (event.kind === "pitch" ? fortune(event) : 0) * (team === event.battingTeam ? 1 : -1) < 0;
    // They stay in their seats after the play, but have talked for long enough.
    const quiet = always ? seconds : Math.min(until, last + SAY);
    for (const rest of ["sit_bench", "rail_lean"] as const) {
      const pairs = row.filter((_, i) => PLACES[i].rest === rest);
      // They stop to watch the pitch, and take it up again once the play has sunk in.
      const seed = `${event.seq}:${team}`;
      chatter(pairs, { seed, rest, from, until: Math.min(until, sets), laughs: true });
      const after = Math.max(from, draft.revealAt + SUNK_IN);
      if (!happy)
        chatter(pairs, { seed: `${seed}:after`, rest, from: after, until: quiet, laughs: !hurt });
    }
    // Last, because whatever is planned earlier would push it out.
    if (happy)
      row.forEach((one, i) => one?.play("celebrate", draft.revealAt + 0.2 * i, "celebrate"));
  }
};
