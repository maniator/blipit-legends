import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, FIRST, yawToward } from "@blipit/scene3d/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import { touches } from "./crossPlate";
import { sulk } from "./losers";
import { jump, takePlaces } from "./mob";
import type { Prize } from "./party";
import { GUESTS, pileFor, showOn } from "./party";
import { breakUp, CUT, FLOOD, recut, roar } from "./pile";
import { callOut, quirks, runOut, sideOf } from "./teammates";

/** How fast a hero runs to meet his team, m/s. */
const MEETS = 3.6;
const HOME_PLATE: GroundPoint = [0, 0];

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

/** The way to a place for somebody who may be running: round in a curve, not on his heel. */
const roundTo = (actor: ActorDraft, t: number, to: GroundPoint) => {
  const { at, yaw } = actor.where(t);
  const speed = actor.speedAt(t - 0.02);
  const ahead: GroundPoint = [
    at[0] + Math.sin(yaw) * speed * 0.3,
    at[1] + Math.cos(yaw) * speed * 0.3,
  ];
  return { via: speed > 2 ? [ahead, to] : [to], from: speed };
};

/** Any other hit or walk that wins it: they run him down wherever he is. */
export const chaseHero = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  { stage, prize, seconds }: { stage: Stage | null; prize: Prize; seconds: number },
): number => {
  const team = event.battingTeam;
  const side = sideOf(team);
  const vary = quirks(event, "walk-off");
  const start = draft.revealAt + 0.3;
  const batter = draft.get("batter");
  const winner = draft.wonBy;
  // Nobody runs after a hitter who made an out: then it is whoever came home on it.
  const hero = winner && event.kind === "pitch" && event.outs > 0 ? draft.get(winner) : batter;

  // Nobody turns off before the base he has to touch for the run to count.
  const first = hero === batter ? touches(hero, FIRST, start) : null;
  const turns = Math.max(start + 2.4, (first ?? 0) + 0.2, hero === batter ? 0 : hero.idleFrom);
  const mates = callOut(draft, event, { team, stage, count: GUESTS[prize] });
  const others = [...draft.actors.values()].filter(
    ({ track }) =>
      track.team === team && track !== hero.track && !/^(mate|coach|exit|bench)_/.test(track.role),
  );
  const deck = draft.actors.get("on_deck");
  if (deck) deck.track.equipment.batUntil = draft.revealAt + CUT;

  const { at: middle, t: caught } = meetingPlace(hero.where(turns).at, { turns, start, side });
  hero.go({ t0: turns, t1: caught, ...roundTo(hero, turns, middle), carry: true });
  hero.loop("celebrate", caught);

  // Everybody runs straight to a place round him and starts jumping when he gets there.
  const leaving = new Map<ActorDraft, number>();
  mates.forEach((mate, i) => leaving.set(mate, start + i * 0.2 + vary.range(0, 0.4)));
  // The man who won it has an arm in the air as he runs on over the plate.
  if (winner) draft.get(winner).reach("throwing", start + 0.5, null, 0.8, "high_five");
  others.forEach((actor) => {
    actor.track.visible = [actor.track.visible[0], 1e6];
    const won = actor.track.role === winner;
    const scored = won ? Math.max(start + 1, actor.idleFrom) : touches(actor, HOME_PLATE, start);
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
    actor.go({ t0: t, t1, ...roundTo(actor, t, to), yaw });
    return t1;
  });
  const inOrder = [...arrivals].sort((a, b) => a - b);
  const joined = Math.max(caught, inOrder[2] ?? caught);
  const until = joined + pileFor(prize);
  people.forEach((actor, i) => jump(actor, arrivals[i] + 0.1, until));
  jump(hero, joined + 0.2, until);
  sulk(draft, { team: (1 - team) as 0 | 1, from: start + 0.4, vary, party: middle });
  breakUp([...people, hero], until);
  roar(draft, joined, team);

  // The run that wins it is the picture, not the hitter somewhere behind it.
  if (winner) {
    // From third he is home so soon that the ball is still the picture until just before.
    const shown = draft.revealAt - (winner === "runner_3" ? 1.3 : 2.4);
    recut(draft, shown, [{ t: shown, kind: "runner", subject: winner }]);
  }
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
  showOn(draft, {
    prize,
    from: joined + 10,
    until: joined + seconds,
    middle,
    hero: hero.track.role,
    team,
  });
  return joined;
};
