import type { DefensivePosition, GroundPoint } from "@blipit/scene3d/field/geometry";
import {
  BASES,
  batterSpot,
  DEFENSIVE_POSITIONS,
  distance,
  dugoutDoor,
  dugoutSpot,
  FIELDER_SPOTS,
  HOME,
  onDeckSpot,
  yawToward,
} from "@blipit/scene3d/field/geometry";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, ActorTrack, ShotKind } from "@blipit/scene3d/timeline/types";
import { resolvePlayerHandedness } from "@feat/gameplay/context/handednessMatchup";
import type { State } from "@feat/gameplay/context/index";
import { isSubstitution } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import type { ActorOptions } from "./actorDraft";
import { battingSide, defenseOf, helmetOf, pitchingHand, throwingHand } from "./cast";
import type { PlayScript } from "./playScript";

/** Who was where when the previous script ended, so the next one starts from there. */
export interface StagePlayer {
  role: ActorRole;
  team: 0 | 1;
  playerId: string | null;
  at: GroundPoint;
  yaw: number;
  throws: "L" | "R";
  hasBat: boolean;
  equipment: ActorTrack["equipment"];
  /** Has a ball to warm up with. */
  hasBall?: boolean;
}

export interface Stage {
  players: StagePlayer[];
  /** Umpires who have left their posts for a play. */
  umpires?: { role: ActorRole; at: GroundPoint; yaw: number }[];
  /** Whose coaches are in their boxes: nobody's between two halves, until the next one starts. */
  coaches?: 0 | 1;
  /** The last script showed a change the booth has news of, such as a new pitcher or a shift. */
  announced?: boolean;
  /** The last picture on the air. */
  shot?: ShotKind;
  /** Who has the ball, if anyone does. */
  holder: ActorRole | null;
  /** The play ended with the umpire ringing someone up. */
  strikeout?: boolean;
}

/** In the dugout or the bullpen, and still there in the next play. */
const STAYS_PUT = /^(bench|pen)_/;

/** Farther than this from the root, metres, a body is not just leaning. */
const CARRIED = 0.8;

/** The next side's coaches take the names of the posts, so whoever goes in has another. */
const leavingCoach = ({ role }: ActorTrack): Pick<StagePlayer, "role" | "playerId"> | null => {
  if (role !== "coach_first" && role !== "coach_third") return null;
  return { role: role === "coach_first" ? "coach_off_first" : "coach_off_third", playerId: role };
};

export const stageAfter = (script: PlayScript, t = script.duration): Stage => {
  const { event } = script;
  const halfOver = "endsHalf" in event && event.endsHalf;
  // Whoever has a ball at that moment, or is about to catch it.
  const holders = new Set(
    script.spareBalls.map((ball) => {
      const next = ball.find(({ kind, t1 }) => kind === "held" && t1 > t);
      return next?.kind === "held" ? next.by : null;
    }),
  );
  const players = script.actors.flatMap((track): StagePlayer[] => {
    if (track.team === null || track.visible[1] <= t) return [];
    const { role, playerId } = (halfOver && leavingCoach(track)) || track;
    // Coaches keep to their boxes, so nobody has to bring them back.
    if (role === "coach_first" || role === "coach_third") return [];
    const { team, throws, equipment } = track;
    const hasBall = holders.has(track.role);
    // Nobody in the dugout or the bullpen slides or swings, so their spot is enough.
    if (STAYS_PUT.test(role)) {
      const { at, yaw } = sampleRoot(track, t);
      return [{ role, team, playerId, throws, equipment, at, yaw, hasBat: false, hasBall }];
    }
    const { root, pose, scale, hasBat } = sampleActor(track, t);
    const { yaw } = root;
    // A slide carries the body away from its root, and a quick script can end in the middle of one.
    const [x, , z] = toWorld(root, scale, pose.pelvis);
    const at: GroundPoint = distance([x, z], root.at) > CARRIED ? [x, z] : root.at;
    return [{ role, team, playerId, throws, equipment, at, yaw, hasBat }];
  });
  const umpires = script.actors
    .filter(({ role }) => role.startsWith("ump_"))
    .map((track) => {
      const { at, yaw } = sampleRoot(track, t);
      return { role: track.role, at, yaw };
    });
  const last = script.ball[script.ball.length - 1];
  const strikeout = script.cues.some((cue) => cue.kind === "umpire" && cue.call === "strikeout");
  const posted = halfOver ? undefined : script.actors.find(({ role }) => role === "coach_first");
  return {
    players,
    umpires,
    coaches: posted?.team ?? undefined,
    announced: isSubstitution(event) || event.kind === "defensive_shift",
    shot: script.shots.filter((shot) => shot.t <= t).pop()?.kind,
    holder: last?.kind === "held" ? last.by : null,
    strikeout,
  };
};

const LEAD: readonly number[] = [3.4, 4.2, 3];
const nextBag = (base: 0 | 1 | 2): GroundPoint => (base === 2 ? HOME : BASES[base + 1]);

/** A leading runner faces the infield with the next base on their right. */
export const leadOff = (base: 0 | 1 | 2): { at: GroundPoint; yaw: number } => {
  const [from, to] = [BASES[base], nextBag(base)];
  const d = distance(from, to);
  const [dx, dz] = [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
  // Third-base runners lead in foul territory.
  const foul = base === 2 ? -0.9 : 0;
  return {
    at: [from[0] + dx * LEAD[base] + foul, from[1] + dz * LEAD[base]],
    yaw: Math.atan2(dz, -dx),
  };
};

/** Just off the bag on the side away from the next base's line. */
export const onBag = (base: 0 | 1 | 2): GroundPoint => {
  const [x, z] = BASES[base];
  return base === 1 ? [x + 0.35, z + 0.25] : [x * 1.015, z];
};

const SHIFTED: Partial<Record<DefensivePosition, GroundPoint>> = {
  "1B": [16, -27],
  "2B": [17, -47],
  SS: [3.5, -42],
  "3B": [-10, -34],
  CF: [8, -97],
  LF: [-36, -80],
};

/** Ready spot for a fielder, mirrored toward the batter's pull side when the shift is on. */
export const fieldSpot = (position: DefensivePosition, state: State): GroundPoint => {
  const spot = FIELDER_SPOTS[position];
  if (position === "P" || position === "C") return spot;
  const known = state.fielderSpots?.[position];
  if (known) return known;
  if (!state.defensiveShift) return spot;
  const batter = resolveBatterPlayerId(state, state.atBat, state.batterIndex[state.atBat]);
  if (battingSide(state, batter) === "L") return SHIFTED[position] ?? spot;
  const mirror: Record<string, DefensivePosition> = {
    "1B": "3B",
    "3B": "1B",
    "2B": "SS",
    SS: "2B",
    LF: "RF",
    RF: "LF",
    CF: "CF",
  };
  const other = SHIFTED[mirror[position]];
  return other && position !== "1B" ? [-other[0], other[1]] : spot;
};

type CastMember = Omit<ActorOptions, "idle">;

/** Everyone the state says is on the field, at their ready spots. */
export const castFor = (state: State): CastMember[] => {
  const batting = state.atBat;
  const fielding = (1 - batting) as 0 | 1;
  const defense = defenseOf(state, fielding);
  const fielders = DEFENSIVE_POSITIONS.map((position): CastMember => {
    const at = fieldSpot(position, state);
    const id = defense[position];
    const throws =
      position === "P"
        ? pitchingHand(state, fielding, id)
        : throwingHand(
            id ? resolvePlayerHandedness(state.handednessByTeam?.[fielding]?.[id], id) : undefined,
            id ? state.playerOverrides?.[fielding]?.[id]?.throwingHand : undefined,
          );
    return {
      role: position,
      team: fielding,
      playerId: id,
      at,
      yaw: yawToward(at, position === "C" ? FIELDER_SPOTS.P : HOME),
      side: throws,
      throws,
      equipment: {
        glove: position === "C" ? "mitt" : "field",
        head: position === "C" ? "mask" : "cap",
      },
    };
  });
  const slot = state.batterIndex[batting];
  const batterId = resolveBatterPlayerId(state, batting, slot);
  const bats = battingSide(state, batterId);
  const nextId = resolveBatterPlayerId(state, batting, (slot + 1) % 9);
  const deck = onDeckSpot(batting);
  const offense: CastMember[] = [
    {
      role: "batter",
      team: batting,
      playerId: batterId,
      at: batterSpot(bats),
      yaw: bats === "R" ? Math.PI / 2 : -Math.PI / 2,
      side: bats,
      throws: "R",
      equipment: { glove: "none", ...helmetOf(state, batterId), batUntil: Infinity },
    },
    {
      role: "on_deck",
      team: batting,
      playerId: nextId,
      at: deck,
      yaw: yawToward(deck, FIELDER_SPOTS.P),
      side: battingSide(state, nextId),
      throws: "R",
      equipment: { glove: "none", ...helmetOf(state, nextId), batUntil: Infinity },
    },
  ];
  const runners = ([0, 1, 2] as const)
    .filter((base) => state.baseLayout[base])
    .map(
      (base): CastMember => ({
        role: `runner_${(base + 1) as 1 | 2 | 3}`,
        team: batting,
        playerId: state.baseRunnerIds?.[base] ?? null,
        ...leadOff(base),
        side: "R",
        throws: "R",
        equipment: { glove: "none", ...helmetOf(state, state.baseRunnerIds?.[base] ?? null) },
      }),
    );
  return [...fielders, ...offense, ...runners];
};

/**
 * Pairs cast members with people already on the field: by identity first, then, for runners
 * the simulator cannot name, by whoever of that team is standing closest to the base.
 */
export const matchStage = (
  cast: CastMember[],
  stage: Stage,
): { origins: Map<ActorRole, StagePlayer>; leaving: StagePlayer[] } => {
  const free = new Set(stage.players);
  const origins = new Map<ActorRole, StagePlayer>();
  const take = (role: ActorRole, player: StagePlayer | undefined): void => {
    if (!player) return;
    origins.set(role, player);
    free.delete(player);
  };
  for (const member of cast) {
    if (!member.playerId) continue;
    take(
      member.role,
      [...free].find((p) => p.team === member.team && p.playerId === member.playerId),
    );
  }
  for (const member of cast) {
    if (origins.has(member.role) || !member.role.startsWith("runner")) continue;
    const near = [...free]
      .filter((p) => p.team === member.team && !(p.playerId && member.playerId))
      .filter((p) => distance(p.at, member.at) < 9)
      .sort((a, b) => distance(a.at, member.at) - distance(b.at, member.at));
    take(member.role, near[0]);
  }
  // Whoever sits in the dugout or waits in the bullpen stays there.
  return { origins, leaving: [...free].filter(({ role }) => !STAYS_PUT.test(role)) };
};

export const nearDugout = (player: StagePlayer): boolean =>
  distance(player.at, dugoutSpot(player.team)) < 2.5 ||
  (["plate", "outfield"] as const).some(
    (door) => distance(player.at, dugoutDoor(player.team, door).inside) < 1.35,
  );
