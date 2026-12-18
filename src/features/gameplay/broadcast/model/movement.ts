import { BASES, clamp01, distanceXZ, headingTo, HOME, interpolate, MOUND } from "./field";
import {
  initialBall,
  isBatted,
  landingPoint,
  PITCH_CONTACT,
  RELEASE,
  sampleBall,
  selectedFielder,
} from "./trajectory";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  BroadcastPlayer,
  BroadcastSnapshot,
  PlayerMotion,
  Vec3,
} from "./types";

const directionPoint = ({ position, heading }: BroadcastPlayer): Vec3 => [
  position[0] + Math.sin(heading),
  position[1],
  position[2] + Math.cos(heading),
];

interface PoseOptions {
  motion?: PlayerMotion;
  motionProgress?: number;
  position?: Vec3;
  facing?: Vec3;
}

function pose(
  player: BroadcastPlayer,
  {
    motion = "idle",
    motionProgress = 0,
    position = player.position,
    facing = directionPoint(player),
  }: PoseOptions = {},
): AnimatedPlayer {
  return {
    ...player,
    position,
    facing,
    heading: headingTo(position, facing),
    motion,
    motionProgress: clamp01(motionProgress),
  };
}

export function sampleBroadcastIdle(snapshot: BroadcastSnapshot): BroadcastFrame {
  return {
    players: snapshot.players.map((p) =>
      pose(p, {
        motion:
          p.role === "batter"
            ? "prepare"
            : p.role === "catcher"
              ? "receive"
              : p.role === "runner"
                ? "lead"
                : "idle",
      }),
    ),
    ball: initialBall(snapshot.players),
    phase: "reset",
  };
}

/** Follow real bases in order, never interpolate a runner straight across the diamond. */
function basePath(
  player: BroadcastPlayer,
  to: number,
  progress: number,
  start: number,
): AnimatedPlayer {
  const from = player.base ?? 0;
  const n = Math.max(1, to - from);
  const t = clamp01((progress - start) / (0.98 - start)) * n;
  const step = Math.min(n - 1, Math.floor(t));
  const current = step === 0 ? player.position : BASES[from + step];
  const target = BASES[Math.min(4, from + step + 1)];
  const position = interpolate(current, target, t - step);
  const facing: Vec3 = [
    position[0] + target[0] - current[0],
    position[1],
    position[2] + target[2] - current[2],
  ];
  return pose(player, {
    position,
    facing,
    motion: progress <= start ? (player.role === "runner" ? "lead" : "swing") : "run",
    motionProgress:
      progress <= start ? progress / Math.max(start, 0.001) : ((progress - start) * 4) % 1,
  });
}

function runAndTag(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  target: number,
): AnimatedPlayer {
  // A successful steal reaches the bag before the throw, a caught steal after.
  const arrival = play.kind === "steal" ? 0.78 : 0.98;
  const t = 0.1 + ((progress - 0.1) * (0.98 - 0.1)) / (arrival - 0.1);
  const running = basePath(player, target, t, 0.1);
  if (progress > arrival - 0.18) {
    return {
      ...running,
      motion: "slide",
      motionProgress: clamp01((progress - arrival + 0.18) / 0.18),
    };
  }
  return running;
}

const hitDestination = {
  single: 1,
  double: 2,
  triple: 3,
  "home-run": 4,
  walk: 1,
  "fielder-choice": 1,
  groundout: 1,
  "double-play": 1,
};

/** Only mark an absent runner as scoring when the official score delta accounts for them. */
function homeScorers(play: BroadcastPlay): Set<string> {
  const runners = play.before.players
    .filter((p) => p.role === "runner")
    .sort((a, b) => (b.base ?? 0) - (a.base ?? 0));
  const missing = runners.filter(
    (p) => !play.after.players.some((next) => next.role === "runner" && next.id === p.id),
  );
  const count =
    play.after.score[play.before.atBat] -
    play.before.score[play.before.atBat] -
    (play.kind === "home-run" ? 1 : 0);
  return new Set((play.halfChanged ? [] : missing).slice(0, Math.max(0, count)).map((p) => p.id));
}

function runnerPose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
): AnimatedPlayer {
  const from = player.base ?? 1;
  if (play.stealBase === from + 1 && (play.kind === "steal" || play.kind === "caught-stealing")) {
    return runAndTag(play, player, progress, play.stealBase);
  }
  if (play.kind === "double-play" && from === 1)
    return basePath(player, 2, progress, PITCH_CONTACT);
  if (play.kind === "fielder-choice") {
    const leadForcedFrom = play.forceBase ? play.forceBase - 1 : -1;
    if (from === leadForcedFrom) return basePath(player, from + 1, progress, PITCH_CONTACT);
  }
  if (!play.halfChanged) {
    const next = play.after.players.find((p) => p.id === player.id && p.role === "runner");
    if (next && next.base !== undefined && next.base > from) {
      return basePath(player, next.base, progress, play.kind === "flyout" ? 0.67 : PITCH_CONTACT);
    }
  }
  if (homeScorers(play).has(player.id)) {
    return basePath(player, 4, progress, play.kind === "flyout" ? 0.67 : PITCH_CONTACT);
  }
  return pose(player, { motion: "lead", motionProgress: progress });
}

function batterPose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
): AnimatedPlayer {
  const dest = hitDestination[play.kind as keyof typeof hitDestination];
  if (dest && progress >= 0.48) {
    const running = basePath(player, dest, progress, 0.48);
    return { ...running, motion: play.kind === "walk" ? "walk" : "run" };
  }
  if (play.kind === "strikeout" && progress > 0.6) {
    const side: Vec3 = [player.position[0] < 0 ? -5 : 5, 0, -3];
    return pose(player, {
      position: interpolate(player.position, side, (progress - 0.6) / 0.4),
      facing: side,
      motion: "walk",
      motionProgress: (progress * 3) % 1,
    });
  }
  return pose(player, {
    motion: play.swung && progress >= 0.16 ? "swing" : "prepare",
    motionProgress: play.swung ? (progress - 0.16) / 0.38 : progress,
  });
}

function defensePose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  nearest: BroadcastPlayer | undefined,
): AnimatedPlayer {
  if (
    player.id === nearest?.id &&
    isBatted(play) &&
    play.kind !== "foul" &&
    play.kind !== "home-run" &&
    progress >= PITCH_CONTACT
  ) {
    const target = landingPoint(play);
    target[1] = 0;
    const position = interpolate(player.position, target, (progress - PITCH_CONTACT) / 0.31);
    const throwing =
      play.kind === "groundout" || play.kind === "double-play" || play.kind === "fielder-choice";
    return pose(player, {
      position,
      facing: progress < 0.67 ? target : BASES[1],
      motion:
        progress < 0.62 && distanceXZ(position, target) > 1
          ? "run"
          : progress > 0.69 && throwing
            ? "throw"
            : play.kind === "flyout"
              ? "catch"
              : "field",
      motionProgress: progress < 0.62 ? (progress * 4) % 1 : (progress - 0.62) / 0.3,
    });
  }
  if (player.role === "pitcher")
    return pose(player, {
      motion:
        play.intentionalWalk || play.kind === "steal" || play.kind === "caught-stealing"
          ? "idle"
          : "pitch",
      motionProgress:
        progress <= RELEASE
          ? (progress / RELEASE) * 0.58
          : 0.58 + ((progress - RELEASE) / (0.52 - RELEASE)) * 0.42,
      facing: HOME,
    });
  if (player.role === "catcher")
    return pose(player, {
      motion:
        (play.kind === "steal" || play.kind === "caught-stealing") && progress > 0.4
          ? "throw"
          : play.kind === "ball"
            ? "block"
            : "receive",
      motionProgress: progress,
      facing: MOUND,
    });
  const covering =
    play.kind === "steal" ||
    play.kind === "caught-stealing" ||
    play.kind === "double-play" ||
    play.kind === "groundout" ||
    (play.kind === "fielder-choice" && play.forceBase !== undefined);
  const targetBase = play.stealBase ?? play.forceBase ?? 1;
  const coverageSlot = targetBase === 1 ? "1B" : targetBase === 2 ? "2B" : "3B";
  if (
    covering &&
    (player.slot === coverageSlot || (play.kind === "double-play" && player.slot === "1B")) &&
    progress > PITCH_CONTACT
  ) {
    const target = BASES[play.kind === "double-play" && player.slot === "1B" ? 1 : targetBase];
    return pose(player, {
      position: interpolate(player.position, target, (progress - PITCH_CONTACT) / 0.3),
      facing: HOME,
      motion: progress < 0.65 ? "run" : play.kind === "caught-stealing" ? "tag" : "catch",
      motionProgress: (progress * 4) % 1,
    });
  }
  return pose(player);
}

function transitionFrame(play: BroadcastPlay, p: number): BroadcastFrame {
  const previous = play.before.players;
  const players = play.after.players.map((player) => {
    const old = previous.find((other) => other.id === player.id);
    const from: Vec3 = old?.position ?? [player.position[0] < 0 ? -25 : 25, 0, -5];
    const moved = distanceXZ(from, player.position) > 0.2;
    return pose(player, {
      motion: moved ? "walk" : "idle",
      motionProgress: (p * 4) % 1,
      position: interpolate(from, player.position, p),
      facing: moved ? player.position : directionPoint(player),
    });
  });
  return { players, ball: initialBall(play.after.players), phase: "reset" };
}

/** Stateless visual sampling; safe to call at any frame rate, seek, or discard. */
export function sampleBroadcastPlay(play: BroadcastPlay, progress: number): BroadcastFrame {
  const p = clamp01(progress);
  if (p >= 1 || play.kind === "other") return sampleBroadcastIdle(play.after);
  if (play.kind === "shift" || play.kind === "substitution") return transitionFrame(play, p);
  const nearest = selectedFielder(play);
  return {
    players: play.before.players.map((player) => {
      if (player.role === "runner") return runnerPose(play, player, p);
      if (player.role === "batter") return batterPose(play, player, p);
      if (player.role === "umpire")
        return pose(player, {
          motion:
            p > 0.55 &&
            ["called-strike", "swinging-strike", "strikeout", "foul"].includes(play.kind)
              ? "call"
              : "idle",
          motionProgress: (p - 0.55) / 0.45,
        });
      return defensePose(play, player, p, nearest);
    }),
    ball: sampleBall(play, p),
    phase: p < PITCH_CONTACT ? "pitch" : p < 0.52 ? "contact" : "field",
  };
}
