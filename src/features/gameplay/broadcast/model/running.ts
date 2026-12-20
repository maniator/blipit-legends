import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { ATTEMPT, attemptTime, mapTime } from "./actionClock";
import { isSteal, PITCH_CONTACT, RELEASE } from "./battery";
import { BASES, clamp01, distanceXZ, headingTo, HOME, interpolate, MOUND } from "./field";
import { TAG_CONTACT } from "./fielding";
import { hittingPlan } from "./hitting";
import { easeBetween } from "./pitchMotion";
import { broadcastElapsedAtProgress } from "./play";
import { pose, stepDistance, stride, turn as face } from "./pose";
import { leaveBox, timeAfterContact, travelFraction } from "./postContact";
import { roundBase } from "./roundBase";
import { releaseBat, travel } from "./sideline";
import { isBatted } from "./spray";
import { stealContact } from "./stealContact";
import type { AnimatedPlayer, BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

/** A secondary lead is presentation only. A tagging runner returns to
 * their original base before breaking on the catch. */
function leadFraction(play: BroadcastPlay, p: number, clearPivot = false) {
  // The pitch, flight and throw use different stretches of the clock.
  // Keep the same short steps on a long fly as on an ordinary pitch.
  const time = (phase: number) =>
    broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, phase);
  if (p < 0.18) return stepDistance(time(p) / Math.min(980, time(0.18)), 0.22, 0.24);
  const start = clearPivot ? 0.88 : 0.42;
  const end = clearPivot ? 1 : 0.63;
  if (p <= start) return 1;
  if (p >= end) return 0;
  const duration = Math.min(980, time(end) - time(start));
  return 1 - stepDistance((time(p) - time(start)) / duration, 0.22, 0.24);
}
const leadSize = (base: number) => (base === 3 ? 0.053 : 0.082);

function lead(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  p: number,
  { clearPivot = false } = {},
) {
  const base = player.base ?? 1;
  const motionProgress = leadFraction(play, p, clearPivot);
  const position = interpolate(player.position, BASES[base + 1], motionProgress * leadSize(base));
  return pose(player, {
    motion: "lead",
    motionProgress,
    position,
    facing: MOUND,
    hands: {
      leadStep: {
        base,
        length: distanceXZ(BASES[base], BASES[base + 1]) * leadSize(base),
        drive: 0,
      },
    },
  });
}
// The exported run has three full gait cycles. The inside foot supports
// the runner at 14% of a cycle, half a cycle later in the mirrored rig.
function leftSupport(player: BroadcastPlayer, cycles: number) {
  const plant = player.handedness === "L" ? 0.64 : 0.14;
  return (4 + (cycles + plant) / 3) % 1;
}

/** The last strides of a standing arrival use the same plant as
 * the ensuing turn in the plate exchange. A force out has no such turn. */
function stopOnBag(actor: AnimatedPlayer, base: number) {
  if (base < 4 && distanceXZ(actor.position, BASES[base]) < 6) {
    actor.hands = { ...actor.hands, arrival: { base, turn: 0 } };
  }
}

// Drive out of the last shuffle, then ease back to route speed on the
// straight. Match both distance and pace before the 12 m corner arc.
const turnMetres = 0.75;
function firstStride(play: BroadcastPlay, covered: number, legs: number) {
  const metres = distanceXZ(BASES[1], BASES[2]);
  const distance = covered * metres;
  const straight = 12.5;
  if (distance >= straight) return;
  const time = (p: number) => broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, p);
  const speed = (legs * metres * 1000) / (time(0.98) - time(PITCH_CONTACT));
  // Integrate a linear rise, a sprint and a short return to cruise.
  // On fast extra-base plays shorten the push to stay below 9.6 m/s.
  const settle = 2.5;
  const room = 2 * straight - settle;
  const rise = Math.max(0, Math.min(2.25, room * (1 - speed / 9.58)));
  const peak = room / (room - rise);
  const remaining = straight - distance;
  const drive =
    distance < rise
      ? (peak * distance ** 2) / (2 * rise)
      : remaining < settle
        ? distance - ((peak - 1) * remaining ** 2) / (2 * settle)
        : peak * (distance - rise / 2);
  // Turn evenly in time, finishing as the first traveling foot loads.
  const plant =
    turnMetres < (peak * rise) / 2
      ? Math.sqrt((2 * turnMetres * rise) / peak)
      : turnMetres / peak + rise / 2;
  return { distance: drive / metres, turn: distance / plant };
}

/** Follow real bases in order, never interpolate a runner straight across the diamond. */
function basePath(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  to: number,
  progress: number,
  start: number,
  throughHome = 0,
): AnimatedPlayer {
  const from = player.base ?? 0;
  const n = Math.max(1, to - from);
  const takingLead = from > 0 && start >= PITCH_CONTACT;
  if (from && progress <= start) return lead(play, player, takingLead ? progress : 0);
  // A secondary lead shortens the first leg. Allocate time by remaining
  // metres so the runner does not speed up after rounding the next bag.
  const headStart = takingLead && start === PITCH_CONTACT ? leadSize(from) : 0;
  const fraction = clamp01((progress - start) / (0.98 - start)) + throughHome;
  const covered = fraction * (n - headStart);
  const push = headStart ? firstStride(play, covered, n - headStart) : undefined;
  const t = headStart + (push?.distance ?? covered);
  const step = Math.min(n - 1, Math.floor(t));
  const current = step === 0 ? player.position : BASES[from + step];
  const target = BASES[Math.min(4, from + step + 1)];
  const position = interpolate(current, target, t - step);
  if (throughHome > 0) {
    position[0] += (target[0] - current[0]) * (t - n);
    position[2] += (target[2] - current[2]) * (t - n);
  }
  // Nine full strides per 90-foot leg. Play one continuous gait across
  // the corner instead of restarting a new cycle at each bag.
  // A mirrored runner still pushes off the same shuffle foot. Match
  // the physical plant as in runAndTag, including on a single leg.
  const phase =
    n > 1
      ? leftSupport(player, 9 * t)
      : (stride(current, position) + (from && player.handedness === "L" ? 1 / 6 : 0)) % 1;
  const corner = Math.round(t);
  if (corner > 0 && corner < n) {
    const arc = roundBase(player, from + corner, t - corner, phase);
    if (arc) return arc;
  }
  const facing: Vec3 = [
    position[0] + target[0] - current[0],
    position[1],
    position[2] + target[2] - current[2],
  ];
  const actor = pose(player, {
    position,
    facing,
    motion: progress <= start ? (player.role === "runner" ? "lead" : "swing") : "run",
    motionProgress: progress <= start ? progress / Math.max(start, 0.001) : phase,
  });
  if (from && step === 0) {
    // After a tag-up there is no head start. Drive off the pad itself.
    const metres = distanceXZ(current, target);
    const drive = (t - headStart) * metres;
    if (drive < 3.6)
      actor.hands = {
        leadStep: {
          base: from,
          length: headStart * metres,
          drive,
        },
      };
    if (drive < turnMetres) {
      const mark = interpolate(current, target, headStart);
      const turn = push?.turn ?? Math.sqrt(drive / turnMetres);
      return face(actor, headingTo(mark, MOUND), actor.heading, turn);
    }
  }
  if (!from && step === 0 && t < 0.13) {
    return face(actor, player.heading, actor.heading, t / 0.13);
  }
  return actor;
}

function runAndTag(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  target: number,
): AnimatedPlayer {
  // A successful steal reaches the bag before the throw. A caught
  // runner stops short as the infielder applies the tag.
  const attempt = { phase: progress, destination: target };
  const safe = play.kind === "steal";
  const arrival = safe ? ATTEMPT.touch : TAG_CONTACT;
  const bag = BASES[target];
  const length = distanceXZ(player.position, bag);
  const start = leadSize(target - 1);
  const leadStep = { base: target - 1, length: length * start, drive: 0 };
  if (progress <= ATTEMPT.break) {
    const phase = clamp01(progress / ATTEMPT.break);
    const position = interpolate(player.position, bag, start * stepDistance(phase, 0.23, 0.27));
    return {
      ...pose(player, {
        position,
        motion: "lead",
        motionProgress: phase,
        facing: MOUND,
        hands: { leadStep },
      }),
      attempt,
    };
  }
  const now = attemptTime(play.kind, progress);
  const begins = attemptTime(play.kind, ATTEMPT.break);
  const touch = attemptTime(play.kind, arrival);
  const t = clamp01((now - begins) / (touch - begins));
  const contact = stealContact(play);
  const end = safe ? 1 : 1 - contact.reach / length;
  const fraction = start + (end - start) * stepDistance(t, 0.17, 0.13);
  const position = interpolate(player.position, bag, fraction);
  const travelHeading = headingTo(player.position, bag);
  const slide = 590;
  const remaining = touch - now;
  const sliding = remaining < slide;
  // A lead always opens toward the next base. Keep the trailing
  // foot first in the sprint even when the running clip is mirrored.
  const gait = (stride(player.position, position) + (player.handedness === "L" ? 1 / 6 : 0)) % 1;
  const motionProgress = sliding
    ? remaining > 0
      ? 0.72 * (1 - remaining / slide)
      : 0.72 + 0.28 * clamp01(-remaining / (attemptTime(play.kind, 1) - touch))
    : gait;
  const actor = pose(player, { position, motion: sliding ? "slide" : "run", motionProgress });
  if (sliding)
    actor.hands = {
      slide: {
        style: contact.style,
        hook: contact.hook,
        stride: gait,
        onBag: safe,
      },
    };
  actor.attempt = attempt;
  if (safe && actor.hands?.slide && motionProgress > 0.924) {
    // Transfer from the palm or heel onto the pad before facing the
    // mound. Keep the attempt and the slide active through recovery.
    const settle = (motionProgress - 0.924) / (1 - 0.924);
    actor.hands.slide.settle = { base: target, progress: settle };
    return face(actor, travelHeading, headingTo(bag, MOUND), (settle - 0.19) / 0.81);
  }
  if (!sliding) {
    actor.strideWeight = clamp01(t / 0.17);
    leadStep.drive = (fraction - start) * length;
    actor.hands = { leadStep };
  }
  return face(actor, headingTo(position, MOUND), travelHeading, t / 0.125);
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
export function runnerDestinations(play: BroadcastPlay): Map<string, number> {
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

export function runnerPose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  destinations: Map<string, number>,
): AnimatedPlayer {
  const from = player.base ?? 1;
  if (play.stealBase === from + 1 && (play.kind === "steal" || play.kind === "caught-stealing")) {
    return runAndTag(play, player, progress, play.stealBase);
  }
  if (play.kind === "double-play" && from === 1) {
    // The pivot has the force before the runner arrives. Ease to a stop
    // short of the bag rather than running through the relay or a held runner.
    const braking = clamp01((progress - 0.82) / 0.18);
    return basePath(play, player, 2, progress - 0.09 * braking ** 2, PITCH_CONTACT);
  }
  if (
    (play.halfChanged || play.after.gameOver) &&
    play.before.outs === 2 &&
    (play.kind === "groundout" || play.kind === "flyout")
  ) {
    // With two outs everyone breaks on contact. There is no new base in
    // the next half's ledger. Ease off at the out, short of the next bag,
    // and let the changeover start from this runner's actual last position.
    const out = play.kind === "flyout" ? 0.67 : play.forceBase === undefined ? 0.69 : 0.82;
    const step = travelFraction(play, progress, PITCH_CONTACT, 0.98);
    const stop = travelFraction(play, out, PITCH_CONTACT, 0.98);
    const brake = clamp01((step - stop) / 0.17);
    const covered = Math.min(step, stop) + 0.17 * brake * (1 - brake / 2);
    const at = PITCH_CONTACT + covered * (0.98 - PITCH_CONTACT);
    const run = basePath(
      play,
      player,
      from + 1,
      progress <= PITCH_CONTACT ? progress : at,
      PITCH_CONTACT,
    );
    return brake < 1 ? run : { ...run, motion: "idle", motionProgress: 0 };
  }
  const forced = play.kind === "fielder-choice" && play.forceBase === from + 1;
  const destination = forced ? from + 1 : destinations.get(player.id);
  if (destination !== undefined && destination > from) {
    const start = play.kind === "flyout" ? 0.67 : play.intentionalWalk ? 0.04 : PITCH_CONTACT;
    // The runner has come to a stop on the bag for a fly. Accelerate
    // over the first few steps, keeping the catch and touch clocks fixed.
    const ramp = play.kind === "flyout" ? 0.22 : 0;
    let arrival = 0.98;
    if (destination === 4) {
      const trailing = play.before.players.filter(
        (p) => p.role === "runner" && (p.base ?? 0) < from && destinations.get(p.id) === 4,
      ).length;
      // After a drive clears the wall (.67), the plate crew takes until
      // .702 to clear the lane. Leave room for three distinct touches
      // before the hitter arrives at .94, even with the bases loaded.
      arrival = play.kind === "home-run" ? 0.83 - trailing * 0.06 : 0.98 - trailing * 0.1;
      if (progress > arrival) {
        // The final scorer has only a fraction of a stride before the cut.
        // Keep the third-base line and cadence through the plate, even when
        // the ball's flight has a nonlinear clock.
        if (arrival === 0.98) {
          const touch = timeAfterContact(play, arrival);
          const through =
            (timeAfterContact(play, progress) - touch) / (touch - timeAfterContact(play, start));
          return basePath(play, player, 4, arrival, start, through / (1 - ramp / 2));
        }
        const exit: Vec3 = [player.team === 0 ? 7 : -7, 0, -2.4];
        // A trail runner can still be sprinting through home on a live
        // ball. Keep jogging toward the gate until the lane behind clears.
        const walking = play.kind === "home-run";
        const position = interpolate(HOME, exit, (progress - arrival) / (walking ? 0.32 : 0.2));
        return pose(player, {
          motion: walking ? "walk" : "run",
          position,
          facing: exit,
          motionProgress: stride(HOME, position, walking),
        });
      }
    }
    const elapsed = travelFraction(play, progress, start, arrival);
    if (progress > start) progress = start + stepDistance(elapsed, ramp, 0) * (0.98 - start);
    const runner = basePath(play, player, destination, progress, start);
    if (runner.motion === "run" && destination < 4) {
      runner.strideWeight = clamp01(((0.98 - progress) * (destination - from)) / 0.052);
    }
    if (!forced && runner.motion === "run") stopOnBag(runner, destination);
    if (ramp && runner.motion === "run")
      runner.strideWeight = Math.min(runner.strideWeight ?? 1, elapsed / (ramp * 0.6));
    return runner;
  }
  // An existing runner held at second stays in their secondary lead until
  // the relay leaves the bag. Their settled position comes from play.after.
  return lead(play, player, progress, { clearPivot: play.kind === "double-play" && from === 2 });
}

/** Only the load absorbs differences between pitch speeds. The final
 * rotation through the zone takes the same time on a foul and a homer.
 * Swing phase 0.54 meets the pitch plane, ahead of the mitt on a miss. */
function cutPhase(play: BroadcastPlay, progress: number, departure: number, crossing: number) {
  const time = (p: number) => broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, p);
  const contact = time(crossing);
  const ms = time(progress) - contact;
  const stay = play.kind === "foul" || !isBatted(play);
  const finish = stay ? 640 : time(departure) - contact;
  return mapTime(
    [
      [time(RELEASE) - contact, 0],
      [-80, 0.44],
      [0, 0.54],
      [100, 0.665],
      [220, 0.766],
      [finish, stay ? 1 : 0.849],
    ],
    ms,
    0,
  );
}

export function batterPose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  crossing = PITCH_CONTACT,
): AnimatedPlayer {
  const dest = hitDestination[play.kind as keyof typeof hitDestination];
  const departure = play.intentionalWalk ? 0.04 : leaveBox(play.kind);
  const actor = battingAction(play, player, progress, departure, dest, crossing);
  if ((!dest && play.kind !== "flyout") || (!play.intentionalWalk && progress < PITCH_CONTACT))
    return actor;
  // Anchor the discarded bat to the box, not the moving runner. Compute
  // both clocks from this play so a seek never needs the previous frame.
  const time = (p: number) =>
    broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, p) / 1000;
  const first = time(departure);
  const now = time(progress);
  const finish = play.intentionalWalk
    ? "prepare"
    : play.kind === "walk"
      ? "take"
      : play.bunt || play.sacrificeBunt
        ? "bunt"
        : "swing";
  const release =
    finish === "swing" ? Math.min(first - 0.06, time(PITCH_CONTACT) + 0.39) : first - 0.08;
  if (now < release - 0.19) return actor;
  if (play.kind === "flyout" && progress === departure) actor.motion = "run";
  actor.hands = {
    ...actor.hands,
    hitting:
      finish === "swing" && now - first < 0.32
        ? (actor.hands?.hitting ?? hittingPlan(play))
        : undefined,
    boxExit: {
      origin: player.position,
      heading: player.heading,
      step: now - first,
      airborne: now - release,
      finish,
    },
  };
  return actor;
}

function battingAction(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  departure: number,
  dest: number | undefined,
  crossing: number,
): AnimatedPlayer {
  if (play.kind === "flyout" && progress >= departure) {
    // Run through the catch, then trade forward speed for a walk into
    // first-base foul territory, leaving the plate clear for a tag-up.
    const afterCatch = Math.max(0, progress - 0.67);
    const turnDuration = 0.12;
    const turn = clamp01(afterCatch / turnDuration);
    const braking = afterCatch - turnDuration * turn * (1 - turn / 2);
    const run = basePath(play, player, 1, progress - braking, departure);
    if (!turn) return run;
    const drift = 11 * braking;
    const position: Vec3 = [run.position[0] - drift, 0, run.position[2] - drift];
    const foul: Vec3 = [position[0] - 5, 0, position[2] - 5];
    const walk = turn >= 0.75;
    return pose(player, {
      position,
      facing: interpolate(run.facing, foul, turn),
      motion: walk ? "walk" : "run",
      motionProgress: walk ? stride(run.position, position, true) : run.motionProgress,
    });
  }
  if (dest && progress >= departure) {
    const homer = play.kind === "home-run";
    const arrival = homer ? 0.94 : 0.98;
    const distance = travelFraction(play, progress, departure, arrival);
    const throughBase = play.kind === "groundout" || play.kind === "double-play";
    const ramp = play.kind === "walk" ? 0.1 : 0.095 / dest;
    const fraction = stepDistance(distance, ramp, throughBase ? 0 : ramp);
    const t = departure + fraction * (0.98 - departure);
    const running = basePath(play, player, dest, t, departure);
    if (throughBase) {
      // Hit the outside edge of first with the inside foot and continue
      // through the bag, leaving room for the covering fielder.
      const foul = 0.32 * clamp01((distance - 0.75) / 0.25);
      const through = clamp01((progress - arrival) / (1 - arrival));
      running.position[0] -= foul + 0.77 * through;
      running.position[2] += 0.56 * through - foul;
      // Place the left foot in its support phase at first. Carry the
      // same stride past the bag instead of freezing at the end of the path.
      const [x, , z] = BASES[1];
      const metres = (running.position[2] - z - (running.position[0] - x)) * Math.SQRT1_2;
      running.motionProgress = leftSupport(player, metres / 3.05);
      if (Math.abs(metres) < 1) running.hands = { throughFirst: metres };
    }
    if (homer && progress >= arrival) {
      return pose(player, {
        position: [...HOME],
        facing: MOUND,
        motion: "celebrate",
        // The same raised arms lower during the turn toward the dugout.
        motionProgress: (0.65 * (progress - arrival)) / (1 - arrival),
      });
    }
    if (!throughBase) stopOnBag(running, dest);
    const strideWeight = clamp01(
      (throughBase ? distance : Math.min(distance, 1 - distance)) / ramp,
    );
    return { ...running, motion: "run", strideWeight };
  }
  if (play.kind === "strikeout" && progress >= 0.55) {
    const side: Vec3 = [Math.sign(player.position[0]) * 3.15, 0, -2.93];
    if (progress < 0.71)
      return releaseBat(player, player, headingTo(player.position, side), (progress - 0.55) / 0.16);
    return travel(player, player.position, side, (progress - 0.71) / 0.29, "walk", 0, true, {
      start: 0.16,
      stop: 0.18,
    });
  }
  if (isSteal(play) && progress >= ATTEMPT.release) {
    // The throw to third crosses the right-hand box. Read the catcher's
    // rise, get small under the throw, then straighten once it has passed.
    const duck =
      play.stealBase === 3 && player.handedness !== "L"
        ? easeBetween(progress, ATTEMPT.receive + 0.017, ATTEMPT.throw - 0.034) *
          (1 - easeBetween(progress, ATTEMPT.throw + 0.03, ATTEMPT.throw + 0.16))
        : 0;
    const taking = progress < ATTEMPT.throw;
    return pose(player, {
      motion: taking ? "take" : "prepare",
      motionProgress: taking
        ? (progress - ATTEMPT.release) / (ATTEMPT.throw - ATTEMPT.release)
        : progress,
      hands: duck ? { duck } : undefined,
    });
  }
  if (progress < RELEASE || play.intentionalWalk || isSteal(play))
    return pose(player, { motion: "prepare", motionProgress: progress });
  const swing = play.bunt || play.sacrificeBunt ? "bunt" : isBatted(play) ? "swing" : "miss";
  const take = play.kind === "ball" && play.pitchType === "slider" ? "check" : "take";
  const motion = play.swung ? swing : take;
  const follow = (progress - PITCH_CONTACT) / (departure - PITCH_CONTACT);
  return pose(player, {
    motion,
    hands: play.swung
      ? {
          hitting: hittingPlan(play),
          barrel: motion === "miss" ? undefined : play.kind === "foul" ? "glance" : play.contact,
        }
      : undefined,
    motionProgress:
      motion === "swing" || motion === "miss"
        ? cutPhase(play, progress, departure, crossing)
        : progress <= PITCH_CONTACT
          ? (0.54 * (progress - RELEASE)) / (PITCH_CONTACT - RELEASE)
          : 0.54 + (0.46 * follow) / 1.5,
  });
}
