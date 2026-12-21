import type { GroundPoint } from "@feat/broadcast/field/geometry";
import {
  distance,
  dugoutSpot,
  FIELDER_SPOTS,
  UMPIRE_SPOTS,
  yawToward,
} from "@feat/broadcast/field/geometry";
import type { State } from "@feat/gameplay/context/index";

import type { ActorDraft } from "./actorDraft";
import type { Cosmetic } from "./cosmetic";
import { cosmeticFor } from "./cosmetic";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage, StagePlayer } from "./stage";
import { castFor, matchStage, nearDugout } from "./stage";
import type { Pacing } from "./types";

type PreKind = "same_batter" | "new_batter" | "new_half" | "stretch" | "opening" | "first_pitch";

/** Seconds of baseball time before the pitcher comes set. */
const LEAD_TIME: Record<Exclude<Pacing, "instant">, Record<PreKind, number>> = {
  realistic: {
    same_batter: 6.8,
    new_batter: 11.5,
    new_half: 22,
    stretch: 44,
    opening: 5,
    first_pitch: 20,
  },
  brisk: { same_batter: 2.6, new_batter: 5, new_half: 8, stretch: 15, opening: 3, first_pitch: 8 },
  fast: {
    same_batter: 0.8,
    new_batter: 1.8,
    new_half: 3,
    stretch: 4,
    opening: 1.5,
    first_pitch: 3,
  },
};

const JOG = 4.6;
const HUSTLE = 6.2;
const WALK = 1.7;

/** What kind of wait comes before the pitch, and who has to move during it. */
export interface Assembly {
  kind: PreKind;
  /** Everyone is in place, the field is clear and the pitcher can come set. */
  ready: number;
  /** When the pitcher has the ball. */
  armed: number;
}

const kindOf = (state: State, stage: Stage | null, batterId: string | null): PreKind => {
  if (!stage || stage.players.length === 0) {
    const untouched = state.inning === 1 && state.atBat === 0 && state.outs === 0;
    return untouched && !state.balls && !state.strikes && state.batterIndex[0] === 0
      ? "first_pitch"
      : "opening";
  }
  const pitcherTeam = stage.players.find((p) => p.role === "P")?.team;
  if (pitcherTeam === state.atBat)
    return state.inning === 7 && state.atBat === 1 ? "stretch" : "new_half";
  const was = stage.players.find((p) => p.role === "batter");
  return was?.playerId === batterId ? "same_batter" : "new_batter";
};

const addUmpires = (draft: ScriptDraft): void => {
  const spots = [
    ["ump_plate", UMPIRE_SPOTS.plate],
    ["ump_first", UMPIRE_SPOTS.first],
    ["ump_third", UMPIRE_SPOTS.third],
  ] as const;
  for (const [role, at] of spots) {
    draft.add({
      role,
      team: null,
      playerId: role,
      at,
      yaw: role === "ump_plate" ? Math.PI : yawToward(at, [0, -14]),
      side: "R",
      equipment: { glove: "none", head: role === "ump_plate" ? "mask" : "cap" },
      idle: "stand",
    });
  }
};

/** Unhurried travel time: a walk for a few steps, a jog across the field. */
const strollSeconds = (metres: number): number =>
  metres < 0.3 ? 0 : metres / (metres < 9 ? WALK : metres > 60 ? 5.4 : JOG) + 0.6;

/** Room people leave each other when they pass, metres. */
const BERTH = 1.6;

/** Waypoints that lead round whoever is standing in the way. */
const around = (from: GroundPoint, to: GroundPoint, others: readonly GroundPoint[]) => {
  const metres = distance(from, to);
  if (metres < BERTH * 2) return [];
  const [dx, dz] = [(to[0] - from[0]) / metres, (to[1] - from[1]) / metres];
  return others
    .map((at) => {
      const [x, z] = [at[0] - from[0], at[1] - from[1]];
      // Along the way, and to the right of it.
      return { at, along: x * dx + z * dz, right: z * dx - x * dz };
    })
    .filter(({ along, right }) => along > 1 && along < metres - 1 && Math.abs(right) < BERTH * 0.75)
    .sort((a, b) => a.along - b.along)
    .filter(({ along }, i, all) => i === 0 || along - all[i - 1].along > BERTH)
    .map(({ at, right }): GroundPoint => {
      const side = right > 0 ? -BERTH : BERTH;
      return [at[0] - dz * side, at[1] + dx * side];
    });
};

interface Errand {
  start: number;
  deadline: number;
  /** Where others stand meanwhile. */
  others?: readonly GroundPoint[];
}

/** Brings someone to a spot by a deadline at a believable speed, without ever jumping. */
const bring = (
  actor: ActorDraft,
  to: { at: GroundPoint; yaw: number },
  { start, deadline, others = [] }: Errand,
): void => {
  const from = actor.where(start).at;
  const metres = distance(from, to.at);
  if (metres < 0.3) {
    actor.face(start, to.yaw);
    return;
  }
  const t1 = Math.min(deadline, start + strollSeconds(metres));
  actor.go({ t0: start, t1, via: [...around(from, to.at, others), to.at], yaw: to.yaw });
};

/**
 * Where to pick someone up when a shortened broadcast leaves no time for the whole walk. The
 * camera opens on a cutaway, so this is an edit, not a teleport.
 */
const editedStart = (from: GroundPoint, to: GroundPoint, seconds: number): GroundPoint => {
  const metres = distance(from, to);
  const reachable = Math.max(0, seconds) * HUSTLE;
  if (metres <= reachable) return from;
  const k = 1 - reachable / metres;
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
};

/** Seconds someone leaving the field needs, at an unhurried pace. */
const exitSeconds = (player: StagePlayer): number => {
  const metres = distance(player.at, dugoutSpot(player.team));
  return metres / (metres > 20 ? JOG : 2.4);
};

const sendOff = (
  draft: ScriptDraft,
  player: StagePlayer,
  { index, gone }: { index: number; gone: number },
): void => {
  if (nearDugout(player)) return;
  const dugout = dugoutSpot(player.team);
  const t0 = Math.min(0.1 * (index % 4), gone / 4);
  const at = editedStart(player.at, dugout, gone - t0);
  const actor = draft.add({
    role: `exit_${index}`,
    team: player.team,
    playerId: player.playerId,
    at,
    yaw: player.yaw,
    side: player.throws,
    throws: player.throws,
    equipment: { ...player.equipment, batUntil: player.hasBat ? Infinity : undefined },
    idle: "stand",
  });
  const t1 = Math.min(gone, t0 + exitSeconds({ ...player, at }));
  actor.go({ t0, t1, via: [dugout] });
  actor.hide(t1);
};

/** Latest anyone sets off, so a realistic wait can be made long enough for all of them. */
const SET_OFF = 1.1;
/** Everyone is still this long before the pitcher comes set. */
const SETTLE = 1.1;

/** How long the field needs before a pitch may be thrown, if nobody is to be hurried. */
const secondsNeeded = (
  cast: ReturnType<typeof castFor>,
  { origins, leaving }: ReturnType<typeof matchStage>,
): number => {
  const arriving = cast.map((member) => {
    const from = origins.get(member.role)?.at ?? dugoutSpot(member.team!);
    return SET_OFF + strollSeconds(distance(from, member.at)) + SETTLE;
  });
  const going = leaving.filter((p) => !nearDugout(p)).map((p) => exitSeconds(p) + 0.8);
  return Math.max(0, ...arriving, ...going);
};

/** Lets a hitter who is staying up fill the wait, and has them dug in by the deadline. */
const resetInBox = (
  batter: ActorDraft,
  post: { at: GroundPoint; yaw: number },
  { from, until, vary }: { from: number; until: number; vary: Cosmetic },
): void => {
  const back = until - batter.lasts("bat_step_in");
  const metres = distance(batter.where(0).at, post.at);
  if (metres > 0.3) {
    // Usually just outside the box since the last pitch.
    if (back > 0.2 && metres < 1) batter.play("bat_step_in", back, "bat_stance");
    else bring(batter, post, { start: 0.1, deadline: until });
    return;
  }
  const spare = until - from;
  if (vary.chance(0.65) && back > from + batter.lasts("bat_step_out") + 1) {
    batter.play("bat_step_out", from, "bat_rest");
    batter.play("bat_step_in", back, "bat_stance");
  } else if (spare > batter.lasts("bat_relax"))
    batter.play("bat_relax", from + vary.range(0, spare - batter.lasts("bat_relax")), "bat_stance");
};

/** Teammates come up the dugout steps in file, not all out of the same spot. */
const inFile = (from: GroundPoint, to: GroundPoint, place: number): GroundPoint => {
  const k = Math.min(0.5, (place * 1.2) / Math.max(1, distance(from, to)));
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
};

/** Puts everyone the state calls for on the field, walking on from wherever they were. */
export const assemble = (
  draft: ScriptDraft,
  state: State,
  { stage, pacing }: { stage: Stage | null; pacing: Exclude<Pacing, "instant"> },
): Assembly => {
  const cast = castFor(state);
  const batterId = cast.find((m) => m.role === "batter")?.playerId ?? null;
  const kind = kindOf(state, stage, batterId);
  const vary = cosmeticFor(`pre:${state.pitchKey ?? 0}:${state.inning}:${batterId}`);
  // Joining a game already under way: everyone is simply at their posts.
  const inPlace = kind === "opening";
  const matched = matchStage(cast, stage ?? { players: [], holder: null });
  const { origins, leaving } = matched;
  const usual = LEAD_TIME[pacing][kind] * vary.range(0.9, 1.12);
  // In a realistic broadcast the game waits for people. Shorter ones cut away and pick them up
  // farther along, so the field is just as clear when the pitch is thrown.
  const ready =
    pacing === "realistic" && !inPlace ? Math.max(usual, secondsNeeded(cast, matched)) : usual;

  const runners = cast.filter(({ role }) => role.startsWith("runner"));
  const others = runners.flatMap(({ role, at }) => [at, origins.get(role)?.at ?? at]);
  const fresh = cast.filter(({ role }) => !origins.has(role)).map(({ role }) => role);

  for (const member of cast) {
    const origin = origins.get(member.role);
    const start = vary.range(0.05, kind === "same_batter" ? 0.4 : SET_OFF) * Math.min(1, ready / 5);
    const runner = member.role.startsWith("runner");
    const deadline = Math.max(
      start + 0.4,
      ready - (runner ? 0.4 : SETTLE) * Math.min(1, ready / 5),
    );
    const source =
      origin?.at ??
      (inPlace
        ? member.at
        : inFile(dugoutSpot(member.team!), member.at, fresh.indexOf(member.role)));
    const staying = member.role === "batter" && kind === "same_batter";
    const at = editedStart(source, member.at, deadline - start);
    const actor = draft.add({
      ...member,
      at,
      yaw: origin?.yaw ?? (inPlace ? member.yaw : yawToward(at, member.at)),
      idle: staying && distance(at, member.at) < 0.3 ? "bat_stance" : "stand",
    });
    if (staying) resetInBox(actor, member, { from: start + 0.5, until: deadline, vary });
    else if (!inPlace) bring(actor, member, { start, deadline, others: runner ? [] : others });
  }
  leaving.forEach((player, index) => sendOff(draft, player, { index, gone: ready * 0.94 }));
  addUmpires(draft);
  const armed = returnBall(draft, stage, { kind, ready, pacing, cast });
  return { kind, ready: Math.max(ready, armed + 0.9), armed };
};

/** Gets the ball back to the pitcher from whoever ended the last play with it. Says when. */
const returnBall = (
  draft: ScriptDraft,
  stage: Stage | null,
  {
    kind,
    ready,
    pacing,
    cast,
  }: Pick<Assembly, "kind" | "ready"> & { pacing: Pacing; cast: ReturnType<typeof castFor> },
): number => {
  const holder = kind === "same_batter" || kind === "new_batter" ? stage?.holder : null;
  if (!holder || holder === "P" || !draft.actors.has(holder) || ready < 2.4) {
    draft.hold(0, "P", "glove");
    return 0;
  }
  const metres = distance(draft.get(holder).where(1).at, FIELDER_SPOTS.P);
  // Wait for the pitcher to finish walking back to the mound.
  const settled = draft.get("P").idleFrom;
  const release = Math.max(1.1, settled + 0.8);
  const arrive = release + Math.max(0.6, metres / 21);
  if (arrive > ready - 0.8 && pacing !== "realistic") {
    draft.hold(0, "P", "glove");
    return 0;
  }
  draft.hold(0, holder, "throwing");
  draft.throwTo({ from: holder, to: "P", release, arrive });
  // Throwing stops whoever was on the way back to their position; send them on again.
  const post = cast.find((member) => member.role === holder);
  if (!post) return arrive;
  const actor = draft.get(holder);
  const free = release + 0.9;
  const back = strollSeconds(distance(actor.where(free).at, post.at));
  const others = cast.filter(({ role }) => role.startsWith("runner")).map(({ at }) => at);
  bring(actor, post, { start: free, deadline: free + back, others });
  return Math.max(arrive, free + back);
};
