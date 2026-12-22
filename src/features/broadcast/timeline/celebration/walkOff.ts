import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, FIRST, yawToward } from "@feat/broadcast/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import { sampleRoot } from "../sampling";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import type { Shot } from "../types";
import type { Trot } from "./homeRun";
import { sulk } from "./losers";
import { mob } from "./mob";
import { callOut, goIn, quirks, runOut, sideOf } from "./teammates";

const TEAM_SIZE = 11;
/** Seconds they jump up and down together. */
const PILE = 14;
/** As fast as people come out of a dugout when the game is won. */
const FLOOD = 6;
/** Seconds after the news that the picture goes to the dugout. */
const CUT = 1.2;
/** Close enough to a base to have touched it, metres. */
const ON_BASE = 0.9;
const HOME_PLATE: GroundPoint = [0, 0];

/** They wait in a half ring that leaves the line from third base open. */
const waitingSpot = (n: number, count: number, middle: GroundPoint): GroundPoint => {
  const open = Math.atan2(-1, -1);
  const angle = open + Math.PI + ((n + 0.5) / count - 0.5) * Math.PI * 1.35;
  const radius = n % 2 ? 2.5 : 3.2;
  return [middle[0] + Math.sin(angle) * radius, middle[1] + Math.cos(angle) * radius];
};

/** Nobody goes on celebrating for ever: arms round shoulders and in, a few at a time. */
const breakUp = (people: readonly ActorDraft[], t: number): void =>
  people.forEach((actor, i) => goIn(actor, t + 1 + ((i * 5) % 7) * 0.9, 1.5));

/** When somebody first gets to a base after `from`, or null if they don't go there. */
const touches = (actor: ActorDraft, base: GroundPoint, from: number): number | null => {
  // One copy for the whole search: the sampler remembers each track it has seen.
  const track = { ...actor.track };
  for (let t = from; t <= actor.arrival; t += 0.1)
    if (distance(sampleRoot(track, t).at, base) < ON_BASE) return t;
  return null;
};

/** Umpires get out of the way of a crowd at the plate. */
const clearPlate = (draft: ScriptDraft, side: 1 | -1): void => {
  const umpire = draft.actors.get("ump_plate");
  const to: GroundPoint = [-side * 7, 6];
  umpire?.go({
    t0: draft.revealAt + 4,
    t1: draft.revealAt + 10,
    via: [to],
    yaw: yawToward(to, [0, 0]),
  });
};

const roar = (draft: ScriptDraft, t: number, team: 0 | 1): void =>
  draft.cue({ t, kind: "crowd", reaction: "roar", intensity: 1, favors: team });

/** These pictures instead of whatever was planned from `t` on. */
export const recut = (draft: ScriptDraft, t: number, shots: readonly Shot[]): void => {
  const kept = draft.shots.filter((shot) => shot.t < t);
  draft.shots.splice(0, Infinity, ...kept, ...shots);
};

/** A home run that ends the game: the whole team is waiting when he gets to the plate. */
export const pileAtPlate = (
  draft: ScriptDraft,
  event: PitchEvent,
  { runners, home, stage }: Trot,
): number => {
  const team = event.battingTeam;
  const side = sideOf(team);
  const vary = quirks(event, "walk-off");
  const hero = draft.get("batter");
  const middle: GroundPoint = [side * 0.5, -0.9];
  const deck = draft.actors.get("on_deck");
  // Whoever was up next throws his bat aside while everybody watches the ball.
  if (deck) deck.track.equipment.batUntil = draft.revealAt + CUT;
  const mates = callOut(draft, event, { team, stage, count: TEAM_SIZE });
  const first = [...(deck ? [{ actor: deck, home: draft.revealAt + 1 }] : []), ...runners];
  const count = first.length + mates.length;

  first.forEach(({ actor, home: scored }, n) => {
    const to = waitingSpot(n, count, middle);
    const t0 = scored + 0.2;
    const t1 = t0 + distance(actor.where(t0).at, to) / 2.4 + 0.5;
    actor.go({ t0, t1, via: [to], yaw: yawToward(to, [-6, -6]) });
    actor.loop("celebrate", t1 + 0.3);
  });
  mates.forEach((mate, i) => {
    const to = waitingSpot(first.length + i, count, middle);
    const t = draft.revealAt + 0.7 + i * 0.28 + vary.range(0, 0.4);
    const arrives = runOut(mate, { t, to, yaw: yawToward(to, [-6, -6]), pace: FLOOD });
    mate.loop(vary.chance(0.3) ? "hop" : "celebrate", arrives + 0.3);
  });
  clearPlate(draft, side);
  sulk(draft, { team: (1 - team) as 0 | 1, from: draft.revealAt + 1, vary, party: middle });

  const until = home + PILE;
  const people = [...first.map(({ actor }) => actor), ...mates];
  mob([hero], people, { middle, from: home + 0.1, until });
  breakUp([...people, hero], until);
  roar(draft, home + 0.2, team);

  return home;
};

/**
 * The pictures of it. Asked for once everything else about the play is planned. Without the trot,
 * only the team on its way to the plate.
 */
export const showPile = (draft: ScriptDraft, side: 1 | -1, trotting: boolean): void => {
  const home = draft.plateAt;
  const from = draft.revealAt;
  const focus: GroundPoint = [side * 0.5, -0.5];
  const out: Shot = { t: from + CUT, kind: "gathering", subject: null, focus: [side * 13, 2] };
  if (!trotting) {
    recut(draft, out.t, [out, { t: from + 4.4, kind: "gathering", subject: null, focus }]);
    return;
  }
  recut(draft, out.t, [
    out,
    { t: from + 4.4, kind: "runner", subject: "batter" },
    { t: from + 8, kind: "player_close", subject: "P" },
    { t: from + 11, kind: "crowd", subject: null },
    { t: from + 13.4, kind: "runner", subject: "batter" },
    { t: home - 2.4, kind: "gathering", subject: null, focus },
    { t: home + 3.4, kind: "crowd", subject: null },
    { t: home + 5.8, kind: "gathering", subject: null, focus },
  ]);
};

/** Any other hit or walk that wins it: they run him down wherever he is. */
export const chaseHero = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  stage: Stage | null,
): number => {
  const team = event.battingTeam;
  const side = sideOf(team);
  const vary = quirks(event, "walk-off");
  const start = draft.revealAt + 0.3;
  const batter = draft.get("batter");
  const scorer = event.moves.find(({ to }) => to === "home")?.from;
  const chased = event.kind === "steal" && typeof scorer === "number" ? scorer + 1 : null;
  const hero = chased ? draft.get(`runner_${chased as 1 | 2 | 3}`) : batter;

  // Nobody turns off before the base he has to touch for the run to count.
  const first = hero === batter ? touches(hero, FIRST, start) : null;
  const turns = Math.max(start + 2.4, (first ?? 0) + 0.2);
  const from = hero.where(turns).at;
  const infield: GroundPoint = [side * 4, -13];
  const k = Math.min(1, 6 / Math.max(1, distance(from, infield)));
  const middle: GroundPoint = [
    from[0] + (infield[0] - from[0]) * k,
    from[1] + (infield[1] - from[1]) * k,
  ];
  const caught = turns + distance(from, middle) / 3.4 + 0.5;
  hero.go({ t0: turns, t1: caught, via: [middle] });

  const mates = callOut(draft, event, { team, stage, count: TEAM_SIZE });
  const others = [...draft.actors.values()].filter(
    ({ track }) =>
      track.team === team && track !== hero.track && !/^(mate|coach|exit|bench)_/.test(track.role),
  );
  const deck = draft.actors.get("on_deck");
  if (deck) deck.track.equipment.batUntil = Math.min(start, draft.revealAt);
  const near = (n: number): GroundPoint => {
    const toward = yawToward(middle, [side * 15, 0]) + (((n * 3) % 7) / 6 - 0.5) * 1.8;
    const radius = 2.4 + (n % 3) * 0.7;
    return [middle[0] + Math.sin(toward) * radius, middle[1] + Math.cos(toward) * radius];
  };
  mates.forEach((mate, i) => {
    const t = start + i * 0.2 + vary.range(0, 0.4);
    runOut(mate, { t, to: near(i), yaw: yawToward(near(i), middle), pace: FLOOD });
  });
  others.forEach((actor, i) => {
    const scored = touches(actor, HOME_PLATE, start);
    const t0 = Math.max(start + 0.6, scored ?? Math.min(actor.arrival, start + 2));
    actor.track.visible = [actor.track.visible[0], 1e6];
    const to = near(mates.length + i);
    actor.go({
      t0,
      t1: t0 + distance(actor.where(t0).at, to) / 5 + 0.6,
      via: [to],
      yaw: yawToward(to, middle),
    });
  });
  sulk(draft, { team: (1 - team) as 0 | 1, from: start + 0.4, vary, party: middle });

  const people = [...mates, ...others];
  // The first ones reach him together; the pile is complete once the last have caught up.
  const arrivals = people.map((actor) => actor.arrival).sort((a, b) => a - b);
  const joined = Math.max(caught, arrivals[Math.floor(arrivals.length * 0.4)] ?? caught);
  hero.loop("celebrate", caught + 0.2);
  const until = joined + PILE;
  mob([hero], people, { middle, from: joined, until });
  breakUp([...people, hero], until);
  roar(draft, joined, team);

  recut(draft, start + 0.8, [
    { t: start + 0.8, kind: "gathering", subject: null, focus: [side * 14, 1] },
    ...(turns > start + 5
      ? [{ t: start + 4.2, kind: "runner", subject: hero.track.role } as const]
      : []),
    { t: turns + 0.6, kind: "gathering", subject: hero.track.role, focus: middle },
    ...(joined > turns + 5
      ? [
          { t: turns + 3.4, kind: "player_close", subject: "P" } as const,
          { t: turns + 5.6, kind: "gathering", subject: null, focus: middle } as const,
        ]
      : []),
    { t: joined + 3, kind: "crowd", subject: null },
    { t: joined + 5.4, kind: "gathering", subject: null, focus: middle },
  ]);
  return joined;
};
