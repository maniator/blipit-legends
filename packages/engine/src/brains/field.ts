import type { Bag, FieldIntent, GroundSpot, PlayerId } from "../contract";
import { clamp } from "../math";
import { isOutfield, releaseTime } from "../people";
import {
  BAG_AT,
  ballAt,
  distance,
  fielderTime,
  insidePark,
  isOnBag,
  LEG,
  lungeReach,
  onPath,
  REACH,
  relayFrom,
  runnerTime,
  throwTime,
  TICKS,
} from "../physics";
import type { FieldView, Reading, Runner } from "./view";
import { runnerTo } from "./view";

/** Bag where a runner could be put out right now, if any. */
const catchAt = (view: FieldView, r: Runner): Bag | null => {
  const forced = view.forced[r.id];
  if (forced) return forced;
  if (r.mustReturn && r.from !== 0) return r.from;
  if (isOnBag(r.along) || r.along < 0.5) return null;
  const back = view.intents[r.id]?.do === "retreat";
  const bag = back ? r.touched : r.touched + 1;
  return bag >= 1 && bag <= 4 ? (bag as Bag) : null;
};

/** A runner with someone standing on the bag in front of them has nowhere to go. */
const isStranded = (view: FieldView, r: Runner, bag: Bag): boolean =>
  view.runners.some(
    (o) => o.id !== r.id && o.along === bag * LEG && view.intents[o.id]?.do !== "advance",
  );

type Me = FieldView["fielders"][number];

/** Nobody to get, so an outfielder sends it in, ahead of the lead runner. */
const throwIn = (view: FieldView, read: Reading): FieldIntent => {
  if (read.relay) return { do: "throw", to: read.relay.id };
  const lead = view.runners[0];
  return lead ? { do: "throw", to: clamp(lead.touched + 1, 2, 4) as Bag } : { do: "hold" };
};

/** Chance of an out with so many seconds to spare. Races are never sure to a tenth. */
const outChance = (spare: number): number => clamp(0.5 + spare * 2.5, 0, 1);
/** Seconds a tag takes longer than touching the bag. */
const TAG = 0.2;
/** What an out at each bag is worth against one at first. */
const WORTH: Record<Bag, number> = { 1: 1, 2: 1.08, 3: 1.12, 4: 1.6 };
/** Lowest chance worth a throw: outfielders have to send it somewhere anyway. */
const [INFIELD_TRIES, OUTFIELD_TRIES] = [0.3, 0.12];

/** The fielder with the ball: get the most out of it that there is time for. */
const withBall = (view: FieldView, read: Reading, me: Me): FieldIntent => {
  const deep = isOutfield(me.spot);
  const batter = view.runners.find((r) => r.from === 0 && r.touched === 0);
  let best: { bag: Bag; score: number; chance: number; r: Runner; arrives: number } | null = null;
  for (const r of view.runners) {
    const bag = catchAt(view, r);
    if (!bag) continue;
    const sure = view.forced[r.id] !== undefined || r.mustReturn;
    const back = view.intents[r.id]?.do === "retreat" || r.mustReturn;
    const arrives = back
      ? runnerTime(Math.abs(r.along - bag * LEG), -r.pace, r.speed)
      : isStranded(view, r, bag)
        ? 9
        : runnerTo(view, r, bag);
    const there = read.ballTo(bag);
    const spare = arrives - there - (sure ? 0 : TAG);
    let chance = outChance(spare);
    // A catcher throws at every runner who isn't there yet.
    if (me.spot === "C" && view.going === r.id && spare > -0.8) chance = Math.max(chance, 0.4);
    if (chance < (deep ? OUTFIELD_TRIES : INFIELD_TRIES)) continue;
    let score = chance * WORTH[bag];
    // For the third out, the surest one: a bag, rather than a runner who may turn around.
    if (view.outs === 2) score = sure ? chance + clamp(spare, 0, 1) * 0.1 : chance * 0.7;
    else if (sure && batter && r !== batter && !view.caught) {
      // The relay to first for two.
      const pivot = releaseTime("2B", true) + distance(BAG_AT[bag], BAG_AT[1]) / 34;
      score += chance * outChance(runnerTo(view, batter, 1) - there - pivot);
    }
    if (!best || score > best.score) best = { bag, score, chance, r, arrives };
  }
  // A runner who was told to stand between two bases has to be walked up to.
  const stuck = view.runners.find(
    (r) =>
      view.intents[r.id]?.do === "hold" &&
      !isOnBag(r.along) &&
      Math.abs(r.pace) < 0.5 &&
      !view.forced[r.id] &&
      !r.mustReturn,
  );
  if (stuck && !deep && (!best || best.r === stuck)) return { do: "go", to: onPath(stuck.along) };
  if (!best) return deep ? throwIn(view, read) : { do: "hold" };
  const { bag, chance } = best;
  const far = distance([me.x, me.z], BAG_AT[bag]);
  const walk = fielderTime(me, BAG_AT[bag], REACH.standing.reach);
  const flies = throwTime(far, me.arm);
  const held = view.ball.mode === "held" ? (view.tick - view.ball.since) / TICKS : 0;
  const ready = Math.max(
    0,
    releaseTime(me.spot, view.throws > 0) - held,
    (me.busyUntil - view.tick) / TICKS,
  );
  const there = read.coverIn(bag);
  // With time to spare, a toss to first is only a risk.
  if (bag === 1 && best.arrives - walk - Math.max(0, me.busyUntil - view.tick) / TICKS > 0.4)
    return { do: "cover", bag };
  // Nobody else is on the way to the bag he is standing next to.
  if (read.cover[bag] === me.id) return { do: "cover", bag };
  // Go yourself when it is as quick, or after a few throws already.
  if (walk < Math.max(ready + flies, there) || view.throws >= 4) return { do: "cover", bag };
  // Nobody is there to take it yet: wait for them.
  if (there > ready + flies + 0.05) return { do: "hold" };
  if (deep && far > relayFrom(bag) && read.relay) return { do: "throw", to: read.relay.id };
  if (bag !== 4) return { do: "throw", to: bag };
  return { do: "throw", to: bag, why: { reason: "throwHome", chance, instead: "first" } };
};

/** How much of a dive's stretch each fielder will try. A miss in the outfield lets the ball roll. */
const nerve = (view: FieldView, me: Me): number => {
  if (!isOutfield(me.spot)) return 0.92;
  if (view.outs === 2) return 0.8;
  return view.runners.length > 1 ? 0.5 : 0.65;
};

/** Ticks ahead at which a dive or a leap has to begin. */
const SOON = 13;

/** Leave the feet for a ball that is about to go by, or play it standing? */
const lungeFor = (view: FieldView, me: Me): FieldIntent | null => {
  const { ball } = view;
  if (ball.mode !== "batted" || me.lunge || view.tick < me.busyUntil) return null;
  if (me.spot === "C" || me.spot === "P") return null;
  const { standing, dive } = REACH;
  let best: { far: number; at: GroundSpot; ahead: number; how: "dive" | "leap" } | null = null;
  const { leaves } = ball.path;
  for (let ahead = 1; ahead <= SOON + 5; ahead++) {
    if (leaves && view.tick + ahead >= leaves.tick) break;
    const { x, z, height, landed } = ballAt(ball.path, view.tick + ahead);
    if (landed && isOutfield(me.spot)) break;
    const seconds = ahead / TICKS;
    const then: GroundSpot = [me.x + me.vx * seconds, me.z + me.vz * seconds];
    const far = distance(then, [x, z]);
    if (height <= standing.top && far <= standing.reach) return null;
    const how = height > standing.top ? "leap" : "dive";
    const { reach, top } = lungeReach(how, then);
    if (height > top || far > reach || (how === "leap" && landed)) continue;
    if (!best || far < best.far) best = { far, at: [x, z], ahead, how };
  }
  if (!best || best.ahead > SOON) return null;
  if (best.how === "leap")
    return { do: "leap", why: { reason: "leap", chance: 0.5, instead: "let it go" } };
  const part = clamp((best.far - standing.reach) / (dive.reach - standing.reach), 0, 1);
  if (part > nerve(view, me)) return null;
  const chance = 0.75 - part * 0.5;
  return { do: "dive", to: best.at, why: { reason: "dive", chance, instead: "play the bounce" } };
};

/** Where a pitcher runs to on a ball to the right side: a few steps short of first. */
const BREAK: GroundSpot = [14.5, -16.5];

export const fielderBrain = (view: FieldView, read: Reading, id: PlayerId): FieldIntent => {
  const me = view.fielders.find((f) => f.id === id)!;
  if (view.ball.mode === "held" && view.ball.by === id) return withBall(view, read, me);
  const reaches = read.stretch[id];
  if (reaches || read.chaser === id) {
    const now = view.intents[id];
    if (me.lunge && now && (now.do === "dive" || now.do === "leap")) return now;
    return lungeFor(view, me) ?? { do: "go", to: insidePark(reaches ?? read.meetAt) };
  }
  if (read.relay?.id === id) return { do: "go", to: read.relay.at };
  for (const bag of [1, 2, 3, 4] as const) if (read.cover[bag] === id) return { do: "cover", bag };
  // On a ball to the right side the pitcher breaks for first, needed or not.
  if (me.spot === "P" && view.ball.mode === "batted" && !read.inAir && read.meetAt[0] > 4)
    return { do: "go", to: BREAK };
  if (read.backup === id) return { do: "go", to: insidePark(read.backupAt) };
  return { do: "hold" };
};
