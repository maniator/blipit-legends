import type { Bag, PlayerId, RunIntent } from "../contract";
import { hypot } from "../math";
import { isOnBag, LEG, TICKS } from "../physics";
import type { FieldView, Reading } from "./view";
import { runnerTo } from "./view";

const GO: RunIntent = { do: "advance" };
const BACK: RunIntent = { do: "retreat" };
const STAY: RunIntent = { do: "hold" };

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
  if (batted && view.outs === 2 && me.touched === me.from) return GO;
  if (batted && read.inAir && !view.caught) {
    // It should be caught: tag up when it is deep enough, otherwise wait a few steps off.
    const deep = hypot(read.meetAt[0], read.meetAt[1]);
    const tag = (me.from === 3 && deep > 60) || (me.from === 2 && deep > 95) || deep < 45;
    if (tag) return home ? STAY : BACK;
    const off = me.along - me.touched * LEG;
    return off > 7 ? BACK : off < 5 ? GO : STAY;
  }
  if (ball.mode === "batted" && view.outs < 2 && !view.caught) {
    // Up high it may yet be caught: go part of the way and watch it come down.
    const { lands, startTick } = ball.path;
    const hang = lands / TICKS;
    const left = hang - (view.tick - startTick) / TICKS;
    if (hang > 1.6 && left > 0) return me.along - me.touched * LEG < 9 ? GO : STAY;
  }
  if (view.forced[id]) return GO;
  // The runner behind has this bag now.
  if (view.runners.some((r) => r.along < me.along && r.touched === me.touched)) return GO;
  if (view.going === id && me.touched === me.from && !view.caught) return GO;
  if (next > 4) return STAY;
  const now = view.intents[id]?.do;
  const ahead = view.runners.filter((r) => r.along > me.along);
  const blocked = ahead.some(
    (r) =>
      r.touched === next && r.along < (next + 0.2) * LEG && view.intents[r.id]?.do !== "advance",
  );
  const spare = read.ballTo(next) - runnerTo(view, me, next);
  // The third out at third is never worth it; with two out, a run is worth a risk.
  const need =
    next === 4
      ? view.outs === 2
        ? -0.1
        : 0.25
      : next === 3
        ? view.outs === 1
          ? 0.3
          : 0.5
        : 0.35;
  if (home) {
    if (careful || blocked || spare <= need) return STAY;
    const reason = view.caught ? "tagUp" : "extraBase";
    return { do: "advance", why: { reason, chance: null, instead: "hold" } };
  }
  // Turning around twice is how runners get caught.
  if (now === "retreat" && ball.mode !== "loose") return BACK;
  const halfway = me.along - me.touched * LEG > LEG * 0.5;
  if (!blocked && spare > (now === "advance" ? (halfway ? -0.4 : 0) : need)) return GO;
  return BACK;
};
