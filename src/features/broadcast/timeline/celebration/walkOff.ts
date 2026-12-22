import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, FIRST, yawToward } from "@feat/broadcast/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import type { Shot } from "../types";
import { crossPlate, touches, walkOn } from "./crossPlate";
import type { Trot } from "./homeRun";
import { sulk } from "./losers";
import { jump, mob, takePlaces } from "./mob";
import { callOut, goIn, quirks, runOut, sideOf } from "./teammates";

const TEAM_SIZE = 11;
/** Seconds they jump up and down together. */
const PILE = 14;
/** As fast as people come out of a dugout when the game is won. */
const FLOOD = 6;
/** Seconds after the news that the picture goes to the dugout. */
const CUT = 1.2;
/** Seconds before the plate that a hitter who has won it throws an arm up. */
const RAISED = 0.9;
/** How fast a hero runs to meet his team, m/s. */
const MEETS = 3.6;
const HOME_PLATE: GroundPoint = [0, 0];

/** They wait in a half ring that leaves the line from third base open. */
const waitingSpot = (n: number, count: number, middle: GroundPoint): GroundPoint => {
  const open = Math.atan2(-1, -1);
  const angle = open + Math.PI + ((n + 0.5) / count - 0.5) * Math.PI * 1.35;
  const radius = [2.1, 2.9, 2.4, 3.2][n % 4];
  return [middle[0] + Math.sin(angle) * radius, middle[1] + Math.cos(angle) * radius];
};

/** Nobody goes on celebrating for ever: arms round shoulders and in, a few at a time. */
const breakUp = (people: readonly ActorDraft[], t: number): void =>
  people.forEach((actor, i) => goIn(actor, t + 1 + ((i * 5) % 7) * 0.9, 1.5));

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
  // Just past the plate, so that he treads on it and runs on into their arms.
  const middle: GroundPoint = [0.7, 0.8];
  const deck = draft.actors.get("on_deck");
  // Whoever was up next throws his bat aside while everybody watches the ball.
  if (deck) deck.track.equipment.batUntil = draft.revealAt + CUT;
  const mates = callOut(draft, event, { team, stage, count: TEAM_SIZE });
  const first = [...(deck ? [{ actor: deck, home: draft.revealAt + 1 }] : []), ...runners];
  const count = first.length + mates.length;

  first.forEach(({ actor, home: scored }, n) => {
    const at = waitingSpot(n, count, middle);
    const past = actor === deck ? scored : crossPlate(actor, scored, { side }).past;
    actor.loop("celebrate", walkOn(actor, past, { at, yaw: yawToward(at, [-6, -6]) }) + 0.3);
  });
  mates.forEach((mate, i) => {
    const to = waitingSpot(first.length + i, count, middle);
    const t = draft.revealAt + 0.7 + i * 0.28 + vary.range(0, 0.4);
    const arrives = runOut(mate, { t, to, yaw: yawToward(to, [-6, -6]), pace: FLOOD });
    mate.loop(vary.chance(0.3) ? "hop" : "celebrate", arrives + 0.3);
  });
  clearPlate(draft, side);
  sulk(draft, {
    team: (1 - team) as 0 | 1,
    from: draft.revealAt + 1,
    vary,
    party: middle,
    clear: true,
  });

  const { touch } = crossPlate(hero, home, { side, to: [middle], pace: 4.2 });
  // An arm goes up as he comes down the line.
  hero.reach("throwing", touch - RAISED, null, 0.8, "high_five");
  draft.plateAt = touch;
  const until = touch + PILE;
  const people = [...first.map(({ actor }) => actor), ...mates];
  mob([hero], people, { middle, from: touch, until });
  breakUp([...people, hero], until);
  // Nobody sits down before he is home.
  roar(draft, touch - 6, team);
  roar(draft, touch + 0.2, team);

  return touch;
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

/** Where a hero on his way back and the first men out of the dugout run into each other. */
const meetingPlace = (
  from: GroundPoint,
  { turns, start, side }: { turns: number; start: number; side: 1 | -1 },
): { at: GroundPoint; t: number } => {
  const door: GroundPoint = [side * 13, -1];
  const metres = distance(from, door);
  const at = (d: number): GroundPoint => [
    from[0] + ((door[0] - from[0]) * d) / metres,
    from[1] + ((door[1] - from[1]) * d) / metres,
  ];
  // Room for the whole pile between him and the rail.
  const furthest = Math.max(1, metres - 4);
  let d = Math.min(2, furthest);
  const theirs = (): number => start + 1.8 + (distance(at(d), door) + 6) / FLOOD;
  while (d < furthest && turns + d / MEETS < theirs()) d += 0.25;
  return { at: at(d), t: turns + 0.3 + d / MEETS };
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

  const scores = event.kind === "pitch" && typeof scorer === "number" && event.result !== "walk";
  const winner = scores ? (`runner_${(scorer + 1) as 1 | 2 | 3}` as const) : null;

  // Nobody turns off before the base he has to touch for the run to count.
  const first = hero === batter ? touches(hero, FIRST, start) : null;
  const turns = Math.max(start + 2.4, (first ?? 0) + 0.2);
  const mates = callOut(draft, event, { team, stage, count: TEAM_SIZE });
  const others = [...draft.actors.values()].filter(
    ({ track }) =>
      track.team === team && track !== hero.track && !/^(mate|coach|exit|bench)_/.test(track.role),
  );
  const deck = draft.actors.get("on_deck");
  if (deck) deck.track.equipment.batUntil = draft.revealAt + CUT;

  const { at: middle, t: caught } = meetingPlace(hero.where(turns).at, { turns, start, side });
  // He was still running: round in a curve, not on his heel.
  const running = hero.where(turns);
  const speed = hero.speedAt(turns - 0.02);
  const round: GroundPoint = [
    running.at[0] + Math.sin(running.yaw) * speed * 0.3,
    running.at[1] + Math.cos(running.yaw) * speed * 0.3,
  ];
  const via = speed > 2 ? [round, middle] : [middle];
  hero.go({ t0: turns, t1: caught, via, from: speed, carry: true });
  hero.loop("celebrate", caught);

  // Everybody runs straight to a place round him and starts jumping when he gets there.
  const leaving = new Map<ActorDraft, number>();
  mates.forEach((mate, i) => leaving.set(mate, start + i * 0.2 + vary.range(0, 0.4)));
  // The man who won it has an arm in the air as he runs on over the plate.
  if (winner) draft.get(winner).reach("throwing", start + 0.5, null, 0.8, "high_five");
  others.forEach((actor) => {
    actor.track.visible = [actor.track.visible[0], 1e6];
    const won = actor.track.role === winner;
    const scored = won ? start + 1 : touches(actor, HOME_PLATE, start);
    leaving.set(actor, Math.max(start + 1, scored ?? Math.min(actor.arrival, start + 2)));
  });
  const people = [...mates, ...others];
  const places = takePlaces(
    people.map((actor) => ({ actor, t: leaving.get(actor)! })),
    middle,
  );
  const arrivals = people.map((actor) => {
    const [t, to] = [leaving.get(actor)!, places.get(actor)!];
    const yaw = yawToward(to, middle);
    if (mates.includes(actor)) return runOut(actor, { t, to, yaw, pace: FLOOD });
    const t1 = t + distance(actor.where(t).at, to) / 5 + 0.6;
    actor.go({ t0: t, t1, via: [to], yaw, from: actor.speedAt(t) });
    return t1;
  });
  const inOrder = [...arrivals].sort((a, b) => a - b);
  const joined = Math.max(caught, inOrder[2] ?? caught);
  const until = joined + PILE;
  people.forEach((actor, i) => jump(actor, arrivals[i] + 0.1, until));
  jump(hero, joined + 0.2, until);
  sulk(draft, { team: (1 - team) as 0 | 1, from: start + 0.4, vary, party: middle });
  breakUp([...people, hero], until);
  roar(draft, joined, team);

  // The run that wins it is the picture, not the hitter somewhere behind it.
  if (winner)
    recut(draft, draft.revealAt - 2.4, [
      { t: draft.revealAt - 2.4, kind: "runner", subject: winner },
    ]);
  // Long enough on him to see it, then the dugout.
  const flood = start + (winner ? 1.7 : 0.8);
  recut(draft, flood, [
    { t: flood, kind: "gathering", subject: null, focus: [side * 14, 1] },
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
