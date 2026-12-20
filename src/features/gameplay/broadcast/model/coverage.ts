import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { attemptCatch, FLIGHT_END } from "./actionClock";
import { appearanceForId } from "./appearance";
import { isSteal } from "./battery";
import { BASES, distanceXZ, FIRST_REACH, FORCE_REACH, HOME, interpolate } from "./field";
import { type Assignment, RELAY_CATCH, releasePoint } from "./fielding";
import { outfieldReturn } from "./outfieldReturn";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import { isBatted, landingPoint, sampleHash, selectedFielder, turfRun } from "./spray";
import { stealContact, stealPocket } from "./stealContact";
import type { TurfRun } from "./turf";
import type { BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

interface BaseCoverage {
  base: number;
  player: BroadcastPlayer;
  source: Vec3;
  relay: boolean;
}

/** Pick distinct receivers for every actual throw. If the normal bag defender
 * fields the ball, a conventional backup covers rather than leaving it empty. */
function baseCoverage(play: BroadcastPlay, collector?: BroadcastPlayer): BaseCoverage[] {
  const stealing = isSteal(play);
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

function collectorAssignment(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  run?: TurfRun,
): Assignment {
  const pocket = run?.pocket ?? landingPoint(play);
  if (play.kind === "flyout") {
    const motion =
      pocket[1] < 0.5 ? "dive" : pocket[1] < 0.8 ? "slide" : pocket[1] > 1.95 ? "jump" : "catch";
    return { player, source: HOME, pocket, motion, catchAt: FLIGHT_END };
  }
  const barehand = !!play.forceBase && !!(play.bunt || play.sacrificeBunt);
  if (!run) {
    const roll =
      (barehand ? 0.28 : 0.9 + 0.42 * sampleHash(play, "hop")) / distanceXZ(HOME, pocket);
    pocket[0] *= 1 + roll;
    pocket[2] *= 1 + roll;
    // The pitcher lifts a bunt from the turf. Only a normal grounder hops into the mitt.
    if (!barehand) pocket[1] = 0.235 + 0.1 * sampleHash(play, "hop-height");
  }
  const catchAt = run ? (play.contact === "ground" ? 0.82 : 0.87) : 0.69;
  const force = play.forceBase;
  return {
    player,
    source: run?.carom?.point ?? HOME,
    pocket,
    run,
    barehand,
    motion: "field",
    catchAt,
    releaseAt: force ? (barehand && force === 2 ? 0.726 : 0.745) : undefined,
    throwTo: force ? BASES[force] : undefined,
  };
}

/** The primary fielder and any backups must agree on where and when
 * the ball exchanges hands. The game alone supplies the chain of outs. */
export function assignments(play: BroadcastPlay): Assignment[] {
  const stealing = isSteal(play);
  if (!stealing && (!isBatted(play) || play.kind === "foul" || play.kind === "home-run")) return [];
  const run = turfRun(play);
  const collector = stealing ? undefined : selectedFielder(play, run);
  const assignments = collector
    ? outfieldReturn(play, collectorAssignment(play, collector, run))
    : [];
  for (const { base, source, player, relay } of baseCoverage(play, collector)) {
    const catchAt = stealing
      ? attemptCatch(base)
      : play.kind === "double-play" && base === 1
        ? RELAY_CATCH
        : 0.82;
    let tag: Vec3 | undefined;
    if (stealing) {
      const prior = BASES[base - 1];
      const { reach, height, style } = stealContact(play);
      tag = interpolate(BASES[base], prior, reach / distanceXZ(BASES[base], prior));
      if (style === "feet-first") {
        // Sweep the outside of the shoe. Centering the pocket on the
        // ankle buries the glove's web in the runner's rising shin.
        tag[0] += base === 2 ? -0.069 : 0.069;
        tag[2] += 0.069;
      }
      tag[1] = height;
    }
    // Meet the throw out in front of the bag, leaving the pivot foot on
    // the pad. A tag has its own receiving lane and sweeping action.
    const bag = BASES[base];
    const reach = base === 1 ? FIRST_REACH : FORCE_REACH;
    const pocket = stealing
      ? stealPocket(base)
      : interpolate(bag, source, reach / Math.max(reach, distanceXZ(bag, source)));
    if (!stealing) {
      const height = appearanceForId(player.id).height;
      pocket[1] = height * (base === 1 ? 1.17 + 0.17 * sampleHash(play, "first-height") : 1.35);
    }
    assignments.push({
      player,
      base,
      source,
      tag,
      pocket,
      motion: "catch",
      catchAt,
      releaseAt: relay ? 0.88 : undefined,
      throwTo: relay ? BASES[1] : undefined,
    });
  }
  const [from, to] = assignments;
  if (from?.motion === "field" && from.releaseAt && !from.barehand && to?.base) {
    // On a short feed the receiving foot still beats the runner at the
    // same instant. Use the extra time to turn and let the cover arrive.
    const gap = distanceXZ(releasePoint(from), to.pocket);
    if (gap < 6) {
      const pace = BROADCAST_REALISTIC_PACE_MS;
      const catchMs = broadcastElapsedAtProgress(pace, play, to.catchAt);
      const flight = 280 + 37 * gap;
      const release = broadcastProgressAtElapsed(pace, play, catchMs - flight);
      if (release > from.releaseAt) {
        from.releaseAt = release;
        from.flipSeconds = flight / 1000;
      }
    }
  }
  return assignments;
}
