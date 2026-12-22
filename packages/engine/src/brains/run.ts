import type { Bag, PlayerId, RunIntent } from "../contract";
import { clamp, hypot } from "../math";
import { ballAt, isOnBag, LEG, TICKS } from "../physics";
import type { FieldView, Reading, Runner } from "./view";
import { runnerTo } from "./view";

const GO: RunIntent = { do: "advance" };
const BACK: RunIntent = { do: "retreat" };
const STAY: RunIntent = { do: "hold" };

/** Seconds in the air below which a ball is a line drive to a runner. */
const LINER = 1.9;

/** Metres from the plate inside which the middle infielders are up close. */
const PLAYED_IN = 34;

/** Metres from the plate beyond which a fly comes down near the wall, or over it. */
const TO_THE_WALL = 95;

/** Seconds to spare a runner wants before trying for a bag nobody makes them take. */
const daylight = (view: FieldView, me: Runner, next: Bag): number => {
  const grounder = view.ball.mode === "batted" && !view.caught && me.from !== 0;
  if (next === 4 && me.from === 3 && grounder) return -0.25;
  if (next === 4) return view.outs === 2 ? -0.2 : -0.08;
  if (next === 2) return me.from === 0 ? -0.2 : 0;
  // A triple has to be a sure thing.
  if (me.from === 0) return view.outs === 1 ? 0.5 : 0.65;
  if (grounder && me.from === 2 && me.touched === 2) return 0.1;
  // With one out, third base is worth the most: a fly or a grounder scores a run from there.
  return view.outs === 1 ? -0.2 : -0.1;
};

/**
 * One runner's choice. `careful` leaves out anything daring; it stands in for a person who has
 * the seat but isn't steering.
 */
export const runnerBrain = (
  view: FieldView,
  read: Reading,
  id: PlayerId,
  careful = false,
): RunIntent => {
  const me = view.runners.find((r) => r.id === id)!;
  if (me.from === 0 && me.touched === 0) return GO;
  if (me.mustReturn) return BACK;
  const next = (me.touched + 1) as Bag;
  const home = isOnBag(me.along);
  const { ball } = view;
  const batted = ball.mode === "batted";
  // After an infield fly the batter is out already, and a catch no longer ends the inning.
  const onContact = view.outs === 2 && view.runners.some((r) => r.from === 0);
  if (batted && onContact && me.touched === me.from) return GO;
  if (batted && !view.caught && !onContact && me.touched === me.from) {
    const off = me.along - me.touched * LEG;
    const since = (view.tick - ball.path.startTick) / TICKS;
    const hang = ball.path.lands / TICKS;
    // A line drive leaves no time to get back, once it is clear that someone has it.
    if (hang > 0.5 && hang < LINER && since < hang && read.shortBy < 0.3)
      return since < 0.6 || home ? STAY : BACK;
    // A high one that comes down near the infield is as good as caught, whoever takes it.
    const down = ballAt(ball.path, ball.path.startTick + ball.path.lands);
    if (hang > 2.4 && since < hang && hypot(down.x, down.z) < 62) return home ? STAY : BACK;
    if (since < hang && hypot(down.x, down.z) > TO_THE_WALL) {
      // Nobody knows yet whether it is caught, off the wall or gone. There is time for all three
      // from third by tagging up, and from first by waiting on the way to second.
      if (me.from === 3) return home ? STAY : BACK;
      if (me.from === 1 && read.shortBy < 1) return off < 18 ? GO : off > 21 ? BACK : STAY;
    }
    if (read.inAir) {
      // It should be caught: tag up when it is deep enough, otherwise wait a few steps off.
      const deep = hypot(read.meetAt[0], read.meetAt[1]);
      const tag = (me.from === 3 && deep > 60) || (me.from === 2 && deep > 88) || deep < 45;
      if (tag) return home ? STAY : BACK;
      return off > 8 ? BACK : off < 6 ? GO : STAY;
    }
    if (hang > 0.5 && since < hang) {
      // Nobody is camped under it. Freeze for a moment, and longer if someone may yet get there.
      if (read.shortBy < 0.3) return off < 9 ? GO : STAY;
      if (hang > 1.2 && since < 0.6) return STAY;
    }
  }
  if (view.forced[id]) return GO;
  // The defense wants two up the middle, so the plate is free unless they are playing in.
  const has = ball.mode === "held" ? ball.by : read.chaser;
  const upMiddle = view.fielders.some(
    (f) => f.id === has && (f.spot === "SS" || f.spot === "2B") && hypot(f.x, f.z) > PLAYED_IN,
  );
  const pairs = view.runners.some((r) => r.from === 1 && view.forced[r.id]);
  // The runner behind has this bag now.
  if (view.runners.some((r) => r.along < me.along && r.touched === me.touched)) return GO;
  if (view.going === id && me.touched === me.from && !view.caught) return GO;
  if (next > 4) return STAY;
  const now = view.intents[id]?.do;
  const ahead = view.runners.filter((r) => r.along > me.along);
  const blocked = ahead.some(
    (r) =>
      r.touched < next ||
      (r.touched === next && r.along < (next + 0.2) * LEG && view.intents[r.id]?.do !== "advance"),
  );
  const spare = read.ballTo(next) - runnerTo(view, me, next);
  // Measured over 280 games: a catch and a tag take time too, so a tie goes to the runner.
  const likely = clamp(0.95 + spare * (spare < 0 ? 2.5 : 0.2), 0.05, 0.98);
  // While a ball is up, nothing is decided yet.
  const up = batted && !view.caught && view.tick < ball.path.startTick + ball.path.lands;
  const go = (chance = likely): RunIntent =>
    up
      ? GO
      : {
          do: "advance",
          why: {
            reason: view.caught && me.touched === me.from ? "tagUp" : "extraBase",
            chance,
            instead: "hold",
          },
        };
  if (me.from === 3 && !careful && !view.caught && pairs && upMiddle)
    return go(Math.max(likely, 0.95));
  const need = daylight(view, me, next) - view.dares;
  if (home) {
    if (careful || blocked || spare <= need) return STAY;
    return go();
  }
  // Turning around twice is how runners get caught.
  if (now === "retreat" && ball.mode !== "loose") return BACK;
  const halfway = me.along - me.touched * LEG > LEG * 0.5;
  // Past halfway the way back is the longer one.
  const least = now !== "advance" ? need : halfway ? Math.min(need - 0.4, 0) : need - 0.15;
  if (!blocked && spare > least) return go();
  return BACK;
};
