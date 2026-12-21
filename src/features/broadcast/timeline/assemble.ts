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

/** Brings someone to a spot by a deadline at a believable speed, without ever jumping. */
const bring = (
  actor: ActorDraft,
  to: { at: GroundPoint; yaw: number },
  { start, deadline }: { start: number; deadline: number },
): void => {
  const metres = distance(actor.where(start).at, to.at);
  if (metres < 0.3) {
    actor.face(start, to.yaw, 0.5);
    return;
  }
  const t1 = Math.min(deadline, start + strollSeconds(metres));
  actor.go({ t0: start, t1, via: [to.at], yaw: to.yaw });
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

/** Out of the box for a breath and a swing or two, then back in, if there is time for it. */
const resetInBox = (batter: ActorDraft, { from, until }: { from: number; until: number }): void => {
  const back = until - batter.lasts("bat_step_in");
  if (back < from + batter.lasts("bat_step_out") + 1) return;
  batter.play("bat_step_out", from, "bat_rest");
  batter.play("bat_step_in", back, "bat_stance");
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

  for (const member of cast) {
    const origin = origins.get(member.role);
    const start = vary.range(0.05, kind === "same_batter" ? 0.4 : SET_OFF) * Math.min(1, ready / 5);
    const runner = member.role.startsWith("runner");
    const deadline = Math.max(
      start + 0.4,
      ready - (runner ? 0.4 : SETTLE) * Math.min(1, ready / 5),
    );
    const source = origin?.at ?? (inPlace ? member.at : dugoutSpot(member.team!));
    const at = editedStart(source, member.at, deadline - start);
    const actor = draft.add({
      ...member,
      at,
      yaw: origin?.yaw ?? (inPlace ? member.yaw : yawToward(at, member.at)),
      idle: "stand",
    });
    if (!inPlace) bring(actor, member, { start, deadline });
    if (member.role === "batter" && kind === "same_batter" && vary.chance(0.65))
      resetInBox(actor, { from: start + 0.7, until: deadline });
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
  bring(actor, post, { start: free, deadline: free + back });
  return Math.max(arrive, free + back);
};
