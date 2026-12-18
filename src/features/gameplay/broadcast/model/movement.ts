import { initialBall, isSteal, sampleBattery } from "./battery";
import { BASES, clamp01, distanceXZ, headingTo, HOME, interpolate, MOUND } from "./field";
import {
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
  HandTargets,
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
  hands?: HandTargets;
  motionProgress?: number;
  position?: Vec3;
  facing?: Vec3;
}

function pose(
  player: BroadcastPlayer,
  {
    hands,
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
    hands,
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

/**
 * Preserve known identities first. Old saved states and a legacy bunt fielder's
 * choice can leave occupied bases with no player ID. Match only those anonymous
 * runners to remaining authoritative anonymous slots without allowing passing,
 * reserving the batter's earned base and accounting for the official score.
 * This is event-local positioning, not a new identity or simulation decision.
 */
function runnerDestinations(play: BroadcastPlay): Map<string, number> {
  const destinations = new Map<string, number>();
  if (play.halfChanged) return destinations;
  const runners = play.before.players
    .filter((p) => p.role === "runner")
    .sort((a, b) => (b.base ?? 0) - (a.base ?? 0));
  const after = play.after.players.filter((p) => p.role === "runner");
  const batterDestination =
    play.kind === "groundout" || play.kind === "double-play"
      ? undefined
      : hitDestination[play.kind as keyof typeof hitDestination];
  const available = after.filter((p) => p.base !== batterDestination);
  const forcedRunner =
    play.kind === "double-play" || play.kind === "fielder-choice"
      ? (play.forceBase ?? 0) - 1
      : play.kind === "caught-stealing"
        ? (play.stealBase ?? 0) - 1
        : -1;
  const eligible = runners.filter((p) => p.base !== forcedRunner);
  for (const player of eligible) {
    if (player.anonymousRunner) continue;
    const next = available.find(
      (p) => !p.anonymousRunner && p.id === player.id && p.base !== undefined,
    );
    if (next?.base !== undefined) destinations.set(player.id, next.base);
  }

  // Only the official score delta can create scoring presentation paths.
  const scoringCount =
    play.after.score[play.before.atBat] -
    play.before.score[play.before.atBat] -
    (play.kind === "home-run" ? 1 : 0);
  const missing = eligible.filter((p) => !destinations.has(p.id));
  for (const scorer of missing.slice(0, Math.max(0, scoringCount))) {
    destinations.set(scorer.id, 4);
  }

  const anonymousDestinations = available
    .filter((p) => p.anonymousRunner && p.base !== undefined)
    .sort((a, b) => (b.base ?? 0) - (a.base ?? 0));
  for (const player of missing) {
    if (!player.anonymousRunner || destinations.has(player.id)) continue;
    const index = anonymousDestinations.findIndex((next) => next.base! >= (player.base ?? 1));
    if (index < 0) continue;
    const [next] = anonymousDestinations.splice(index, 1);
    destinations.set(player.id, next.base!);
  }
  return destinations;
}

function runnerPose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  destinations: Map<string, number>,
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
  const destination = destinations.get(player.id);
  if (destination !== undefined && destination > from) {
    return basePath(player, destination, progress, play.kind === "flyout" ? 0.67 : PITCH_CONTACT);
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

interface BaseCoverage {
  base: number;
  player: BroadcastPlayer;
  source: Vec3;
  relay: boolean;
}

/** Pick distinct receivers for every actual throw. If the normal bag defender
 * fields the ball, a conventional backup covers rather than leaving it empty. */
function baseCoverage(play: BroadcastPlay, collector?: BroadcastPlayer): BaseCoverage[] {
  const stealing = play.kind === "steal" || play.kind === "caught-stealing";
  const target = stealing ? play.stealBase : play.forceBase;
  if (!target) return [];
  const candidates = play.before.players.filter(
    (p) => (p.role === "fielder" || p.role === "pitcher") && (stealing || p.id !== collector?.id),
  );
  const covered = new Set<string>();
  const preferences: Record<number, string[]> = {
    1: ["1B", "P", "2B", "SS"],
    2: ["2B", "SS", "CF", "P"],
    3: ["3B", "SS", "P", "LF"],
  };
  function choose(base: number, source: Vec3, relay = false): BaseCoverage[] {
    const available = candidates.filter((p) => !covered.has(p.id));
    const player =
      preferences[base].map((slot) => available.find((p) => p.slot === slot)).find(Boolean) ??
      available.sort(
        (a, b) => distanceXZ(a.position, BASES[base]) - distanceXZ(b.position, BASES[base]),
      )[0];
    if (!player) return [];
    covered.add(player.id);
    return [{ base, player, source, relay }];
  }
  const first = choose(target, stealing ? HOME : landingPoint(play), play.kind === "double-play");
  const second = play.kind === "double-play" ? choose(1, BASES[target]) : [];
  return [...first, ...second];
}

function defensePose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  nearest: BroadcastPlayer | undefined,
  coverage: BaseCoverage[],
  battery: ReturnType<typeof sampleBattery>,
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
    const throwing = play.forceBase !== undefined;
    return pose(player, {
      position,
      facing: progress < 0.67 ? target : play.forceBase ? BASES[play.forceBase] : HOME,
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
  const baseReceiver = coverage.find(({ player: receiver }) => receiver.id === player.id);
  if (baseReceiver && progress > PITCH_CONTACT) {
    const { base, source, relay } = baseReceiver;
    const bag = BASES[base];
    // Stay a half step to the inside of the incoming throw so the players'
    // bodies don't occupy the bag's exact center along with the runner/ball.
    const target = interpolate(bag, source, 0.5 / Math.max(0.5, distanceXZ(bag, source)));
    target[1] = 0;
    const arrived = progress >= 0.65;
    const relaying = relay && progress > 0.82;
    const position = interpolate(player.position, target, (progress - PITCH_CONTACT) / 0.29);
    return pose(player, {
      position,
      facing: relaying ? BASES[1] : arrived ? source : target,
      motion: !arrived
        ? "run"
        : relaying
          ? "throw"
          : play.kind === "caught-stealing"
            ? "tag"
            : "catch",
      motionProgress: !arrived
        ? ((progress - PITCH_CONTACT) * 4) % 1
        : relaying
          ? (progress - 0.82) / 0.15
          : (progress - 0.65) / 0.2,
    });
  }
  if (player.role === "pitcher")
    return pose(player, {
      hands: battery.pitcher,
      position: battery.step,
      motion: play.intentionalWalk || isSteal(play) ? "idle" : "pitch",
      motionProgress:
        progress <= RELEASE
          ? (progress / RELEASE) * 0.58
          : 0.58 + ((progress - RELEASE) / (0.52 - RELEASE)) * 0.42,
      facing: HOME,
    });
  if (player.role === "catcher")
    return pose(player, {
      motion: battery.returningThrow ? "throw" : "receive",
      motionProgress: battery.returningThrow ? battery.motionProgress : progress,
      hands: battery.catcher,
      facing: MOUND,
    });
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
  const battery = sampleBattery(play, p);
  const nearest = selectedFielder(play);
  const coverage = baseCoverage(play, nearest);
  const destinations = runnerDestinations(play);
  return {
    players: play.before.players.map((player) => {
      if (player.role === "runner") return runnerPose(play, player, p, destinations);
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
      return defensePose(play, player, p, nearest, coverage, battery);
    }),
    ball: p >= PITCH_CONTACT && isBatted(play) ? sampleBall(play, p) : battery.ball,
    phase: p < PITCH_CONTACT ? "pitch" : p < 0.52 ? "contact" : "field",
  };
}
