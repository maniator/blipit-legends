import type { Bag, FieldIntent, PlayerId } from "../contract";
import { isOutfield, releaseTime } from "../people";
import { BAG_AT, distance, isOnBag, LEG } from "../physics";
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

/** Nobody to get, so an outfielder sends it to the bag in front of the lead runner. */
const throwIn = (view: FieldView): FieldIntent => {
  const lead = view.runners[0];
  return lead ? { do: "throw", to: Math.min(4, lead.touched + 1) as Bag } : { do: "hold" };
};

/** The fielder with the ball: get the most valuable runner there is time for. */
const withBall = (
  view: FieldView,
  read: Reading,
  me: FieldView["fielders"][number],
): FieldIntent => {
  const deep = isOutfield(me.spot);
  let best: { bag: Bag; score: number } | null = null;
  for (const r of view.runners) {
    const bag = catchAt(view, r);
    if (!bag) continue;
    const sure = view.forced[r.id] !== undefined || r.mustReturn;
    const arrives =
      view.intents[r.id]?.do === "retreat" || r.mustReturn
        ? Math.abs(r.along - bag * LEG) / r.speed
        : isStranded(view, r, bag)
          ? 9
          : runnerTo(view, r, bag);
    // A tag takes a moment longer than touching the bag.
    const spare = arrives - read.ballTo(bag) - (sure ? 0 : 0.15);
    // A catcher throws at every runner who isn't there yet.
    const stealing = me.spot === "C" && view.going === r.id;
    if (spare < (stealing ? -0.8 : deep ? -0.5 : bag === 1 ? -0.1 : 0.05)) continue;
    const score = view.outs === 2 ? Math.min(spare, 1.5) : bag + Math.min(spare, 0.6);
    if (!best || score > best.score) best = { bag, score };
  }
  if (!best) return deep ? throwIn(view) : { do: "hold" };
  const far = distance([me.x, me.z], BAG_AT[best.bag]);
  const walk = far / me.speed;
  const thrown = releaseTime(me.spot) + far / me.arm;
  // Go yourself when it is as quick, when nobody is there yet, or after a few throws already.
  if (walk < thrown || read.coverIn(best.bag) > thrown + 0.1 || view.throws >= 4)
    return { do: "cover", bag: best.bag };
  return { do: "throw", to: best.bag };
};

export const fielderBrain = (view: FieldView, read: Reading, id: PlayerId): FieldIntent => {
  const me = view.fielders.find((f) => f.id === id)!;
  if (view.ball.mode === "held" && view.ball.by === id) return withBall(view, read, me);
  for (const bag of [1, 2, 3, 4] as const) if (read.cover[bag] === id) return { do: "cover", bag };
  if (read.chaser === id) return { do: "go", to: read.meetAt };
  if (read.backup === id) return { do: "go", to: read.backupAt };
  return { do: "hold" };
};
