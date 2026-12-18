import { fnv1a } from "@storage/hash";

import { BROADCAST_REALISTIC_PACE_MS, BROADCAST_SLOW_PACE_MS } from "../pacingConstants";
import { circleSchedule } from "./benchRoutes";
import { brushRoute } from "./brushRoute";
import { dugout } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  BroadcastSnapshot,
  Vec3,
} from "./types";

const preparations = [
  "practice",
  "gloves",
  "helmet",
  "sleeve",
  "guard",
  "plate",
  "coach",
  "dugout",
] as const;
const defense = ["glove", "stretch", "shift"] as const;

export interface Routine {
  kind:
    | (typeof preparations)[number]
    | (typeof defense)[number]
    | "ball"
    | "called-strike"
    | "swinging-strike"
    | "foul"
    | "step-out"
    | "inspect"
    | "weight"
    | "offer-bat"
    | "accept-bat"
    | "watch"
    | "cap"
    | "grip"
    | "mound"
    | "sign"
    | "signal"
    | "mask"
    | "brush"
    | "check-coach"
    | "talk";
  /** Local time from the neutral pose back to the same pose. */
  time: number;
  removing?: boolean;
  weighted?: boolean;
  target?: Vec3;
}
export interface RoutinePlayer extends AnimatedPlayer {
  routine?: Routine;
}
export interface RoutineFrame extends BroadcastFrame {
  players: RoutinePlayer[];
}

export interface RoutineClock {
  snapshot: BroadcastSnapshot;
  play: BroadcastPlay | null;
  progress: number;
  restMs: number;
  speed: number;
  reducedMotion?: boolean;
  transitionProgress?: number;
}

function action(player: AnimatedPlayer, routine: Routine): RoutinePlayer {
  if (!(routine.time > 0 && routine.time < 1)) return player;
  return routine.kind === "practice"
    ? { ...player, motion: "practice", motionProgress: routine.time, routine }
    : { ...player, routine };
}

function prepare(
  player: AnimatedPlayer,
  { kind, time, snapshot }: { kind: Routine["kind"]; time: number; snapshot: BroadcastSnapshot },
) {
  const base = player.base === 1 ? "first-coach" : "third-coach";
  const target =
    kind === "coach" || kind === "check-coach"
      ? snapshot.sideline?.find((a) => a.slot === base)?.position
      : kind === "dugout"
        ? dugout(player.team)
        : undefined;
  return action(player, { kind, time, target });
}

/** Use the same hitter's recovery after a take, miss or foul. A dry swing
 * begins only after the real bat has returned and never on a live advance. */
function recovery(player: AnimatedPlayer, clock: RoutineClock, ball: Vec3) {
  const { play, progress: p, snapshot } = clock;
  if (!play || p >= 1 || p <= 0.38) return player;
  const { kind } = play;
  if (kind !== "ball" && kind !== "foul" && kind !== "swinging-strike" && kind !== "called-strike")
    return player;
  const reveal = kind === "foul" ? 0.67 : 0.38;
  const start = kind === "foul" ? 0.753 : 0.568;
  if (p < start) {
    const target =
      kind === "foul"
        ? ball
        : kind === "called-strike"
          ? play.before.players.find((a) => a.role === "umpire")?.position
          : undefined;
    return action(player, { kind, time: (p - reveal) / (start - reveal), target });
  }
  if (player.motionProgress < 1) return player;
  const style = parseInt(fnv1a(player.id), 16);
  const variation = (style + 3 * snapshot.pitchKey) % preparations.length;
  const step = (kind === "foul" || kind === "swinging-strike") && variation % 3 === 0;
  const time = (p - start) / (0.995 - start);
  return prepare(player, { kind: step ? "step-out" : preparations[variation], time, snapshot });
}

/** Independent rhythms in the time when the defense has already returned to position.
 * The battery shares a signal and acknowledgement near the end of the break. */
function betweenBatters(player: AnimatedPlayer, clock: RoutineClock) {
  const t = player.motionProgress;
  const seed = parseInt(fnv1a(player.id), 16) + clock.snapshot.pitchKey;
  const offset = (seed % 17) * 0.005;
  switch (player.role) {
    case "pitcher":
      if (t < 0.35) return action(player, { kind: "mound", time: (t - 0.07 - offset) / 0.2 });
      if (t < 0.58) return action(player, { kind: "cap", time: (t - 0.35) / 0.21 });
      if (t < 0.81) return action(player, { kind: "grip", time: (t - 0.58) / 0.21 });
      return action(player, { kind: "sign", time: (t - 0.81) / 0.18 });
    case "catcher":
      return t < 0.6
        ? action(player, { kind: "mask", time: (t - 0.18 - offset) / 0.29 })
        : action(player, { kind: "signal", time: (t - 0.7) / 0.22 });
    case "umpire":
      return t < 0.5
        ? action(player, { kind: "mask", time: (t - 0.09 - offset) / 0.27 })
        : action(player, {
            kind: "talk",
            time: (t - 0.5) / 0.32,
            target: clock.snapshot.players.find((a) => a.role === "catcher")?.position,
          });
    case "fielder":
      return action(player, {
        kind: defense[seed % 3],
        time: (t - 0.09 - offset * 3) / (0.38 + offset * 2),
      });
    default:
      return player;
  }
}

function rest(player: AnimatedPlayer, clock: RoutineClock) {
  const { restMs: ms, snapshot } = clock;
  const seed = parseInt(fnv1a(player.id), 16) + snapshot.pitchKey;
  const time = (ms - 125 - (seed % 400)) / 2240;
  if (clock.speed >= BROADCAST_SLOW_PACE_MS && ms < 3000) {
    switch (player.role) {
      case "runner":
        return prepare(player, { kind: "check-coach", time, snapshot });
      case "pitcher":
        return action(player, { kind: seed % 3 ? "grip" : "cap", time });
      case "catcher":
        return action(player, { kind: "signal", time: (ms - 1650) / 1190 });
      case "fielder":
        return action(player, { kind: defense[seed % 3], time });
      case "umpire":
        return action(player, { kind: "mask", time });
      case "batter":
        return prepare(player, { kind: preparations[seed % preparations.length], time, snapshot });
      case "on-deck":
        return action(player, { kind: seed % 2 ? "inspect" : "stretch", time });
    }
  }
  return player;
}

export function sampleRoutines(frame: BroadcastFrame, clock: RoutineClock): RoutineFrame {
  if (clock.reducedMotion || clock.speed < BROADCAST_REALISTIC_PACE_MS || clock.snapshot.gameOver)
    return frame;
  const p = clock.transitionProgress ?? 0;
  const change = frame.transition?.kind === "next-batter" || frame.transition?.kind === "home-run";
  const circle = circleSchedule(clock.play);
  const exchange =
    change &&
    p > 0.58 &&
    p < 0.99 &&
    clock.snapshot.pitchKey % 2 === 1 &&
    frame.players.some((a) => a.slot === "in-hole") &&
    frame.players.some((a) => a.slot === "dugout");
  const returning =
    !frame.transition &&
    frame.phase === "field" &&
    clock.play &&
    !clock.play.halfChanged &&
    ["ball", "foul", "called-strike", "swinging-strike"].includes(clock.play.kind);
  const players = frame.players.map((player) => {
    if (returning && player.slot === "in-hole")
      return action(player, { kind: "watch", time: (clock.progress - 0.54) / 0.45 });
    if (exchange && (player.slot === "in-hole" || player.slot === "dugout"))
      return action(player, {
        kind: player.slot === "dugout" ? "offer-bat" : "accept-bat",
        time: (p - 0.58) / 0.41,
      });
    if (
      change &&
      player.role === "on-deck" &&
      !circle.busy &&
      player.motion !== "walk" &&
      p >= circle.set &&
      p < 0.998 &&
      clock.snapshot.pitchKey % 3 !== 2
    ) {
      if (p >= circle.rehearsal && p < circle.finish)
        return {
          ...player,
          routine: { kind: "practice" as const, time: player.motionProgress, weighted: true },
        };
      const removing = p >= circle.finish;
      return {
        ...player,
        routine: {
          kind: "weight" as const,
          time: removing
            ? (p - circle.finish) / (0.998 - circle.finish)
            : (p - circle.set) / (circle.rehearsal - circle.set),
          removing,
        },
      };
    }
    if (
      player.role === "umpire" &&
      frame.transition?.kind === "next-batter" &&
      clock.play &&
      clock.transitionProgress !== undefined
    ) {
      const route = brushRoute(player, { play: clock.play, progress: clock.transitionProgress });
      if (route) return route;
    }
    if (
      player.hands?.holding ||
      player.attempt ||
      player.motion === "walk" ||
      player.motion === "run"
    )
      return player;
    if (frame.transition) {
      if (player.role === "umpire" && frame.transition.kind === "changeover") {
        // No conversation with the incoming catcher while he is still in the dugout.
        return action(player, { kind: "mask", time: (p - 0.09) / 0.16 });
      }
      if (player.motion === "reset-stance") return betweenBatters(player, clock);
      if (
        player.role === "runner" &&
        player.motion === "lead" &&
        frame.transition.kind === "next-batter"
      )
        return prepare(player, {
          kind: "check-coach",
          time: ((clock.transitionProgress ?? 0) - 0.38 - (player.base ?? 0) * 0.043) / 0.27,
          snapshot: clock.snapshot,
        });
      return player;
    }
    if (frame.phase === "reset") return rest(player, clock);
    if (player.role === "batter") return recovery(player, clock, frame.ball);
    if (returning && clock.progress > 0.57) {
      const seed = parseInt(fnv1a(player.id), 16) + clock.snapshot.pitchKey;
      const start = clock.play?.kind === "foul" ? 0.715 : 0.585;
      const time = (clock.progress - start - (seed % 9) * 0.006) / (0.94 - start);
      if (
        player.role === "fielder" &&
        player.motion === "idle" &&
        (!player.defense || (player.defense.role === "read" && !player.defense.ready)) &&
        !player.hands &&
        seed % 4 < 2
      )
        return action(player, { kind: seed % 2 ? "shift" : "glove", time });
      if (player.role === "runner" && player.motion === "lead" && seed % 3 === 0)
        return prepare(player, { kind: "check-coach", time, snapshot: clock.snapshot });
      if (player.role !== "on-deck") return player;
      const kind = (["stretch", "practice", "inspect", "coach"] as const)[seed % 4];
      return prepare(player, {
        kind,
        time: (clock.progress - 0.57 - (seed % 7) * 0.009) / 0.359,
        snapshot: clock.snapshot,
      });
    }
    return player;
  });
  return { ...frame, players };
}
