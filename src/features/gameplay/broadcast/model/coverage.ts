import { isSteal } from "./battery";
import { BASES, distanceXZ, HOME, interpolate } from "./field";
import { type Assignment, RELAY_CATCH } from "./fielding";
import { isBatted, landingPoint, selectedFielder } from "./spray";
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

function collectorAssignment(play: BroadcastPlay, player: BroadcastPlayer): Assignment {
  const pocket = landingPoint(play);
  if (play.kind === "flyout") {
    const motion = play.contact === "line" ? "dive" : play.contact === "deep" ? "jump" : "catch";
    return { player, source: HOME, pocket, motion, catchAt: 0.67 };
  }
  const hit = ["single", "double", "triple"].includes(play.kind);
  const roll = (hit ? 3.1 : 0.65) / distanceXZ(HOME, pocket);
  pocket[0] *= 1 + roll;
  pocket[2] *= 1 + roll;
  pocket[1] = 0.32;
  const catchAt = hit ? (play.contact === "ground" ? 0.82 : 0.87) : 0.69;
  const force = play.forceBase;
  return {
    player,
    source: HOME,
    pocket,
    motion: "field",
    catchAt,
    releaseAt: force ? 0.745 : undefined,
    throwTo: force ? BASES[force] : undefined,
  };
}

/** The primary fielder and any backups must agree on where and when
 * the ball exchanges hands. The game alone supplies the chain of outs. */
export function assignments(play: BroadcastPlay): Assignment[] {
  const stealing = isSteal(play);
  if (!stealing && (!isBatted(play) || play.kind === "foul" || play.kind === "home-run")) return [];
  const collector = stealing ? undefined : selectedFielder(play);
  const assignments = collector ? [collectorAssignment(play, collector)] : [];
  for (const { base, source, player, relay } of baseCoverage(play, collector)) {
    const [x, , z] = BASES[base];
    const catchAt = stealing
      ? 0.85
      : play.kind === "double-play" && base === 1
        ? RELAY_CATCH
        : 0.82;
    let tag: Vec3 | undefined;
    if (stealing) {
      const prior = BASES[base - 1];
      const reach = play.kind === "caught-stealing" ? 0.36 : 0.06;
      tag = interpolate(BASES[base], prior, reach / distanceXZ(BASES[base], prior));
      tag[1] = 0.25;
    }
    assignments.push({
      player,
      base,
      source,
      tag,
      pocket: [x, 1.35, z],
      motion: "catch",
      catchAt,
      releaseAt: relay ? 0.88 : undefined,
      throwTo: relay ? BASES[1] : undefined,
    });
  }
  return assignments;
}
