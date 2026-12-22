import type { PlateSpot } from "@blipit/engine";
import type { PitchSpot } from "@feat/broadcast/booth/writer/context";
import { cosmeticFor } from "@feat/broadcast/timeline/cosmetic";
import type { PitchEvent, PlayEvent } from "@feat/gameplay/context/playEvents";

/** What somebody took a pitch for from where they sat. */
export type Impression = "strike" | "ball" | "unsure";

/**
 * A pitch the announcers want to talk about. They judge it by eye, so they may be wrong, about a
 * call that was right or one that was not. None of it touches the game: the umpire's call stands.
 */
export interface CloseLook {
  /** A moment with the zone over the live picture, or a replay with a discussion. */
  level: "glance" | "breakdown";
  /** A pitch taken, or a strikeout on a swing at something off the plate. */
  about: "call" | "chase";
  /** What the umpire said. For a chase, a strike. */
  called: "strike" | "ball";
  /** What it was. */
  truth: "strike" | "ball";
  /** The edge it was nearest to, or the side it missed on. */
  edge: Exclude<PitchSpot, "middle">;
  /** How far outside the zone, in half zones; negative inside it. */
  off: number;
  walt: Impression;
  josie: Impression;
}

/** How far off the announcers' eyes are, in half zones. A plate umpire's are about 0.15. */
const EYE = 0.2;
/** This near the edge, as it looked to them, they would not say. */
const TOO_CLOSE = 0.08;
/** Up to here from the edge, as it looked to them, a pitch is close. */
const CLOSE = 0.12;
/** Off the plate by this much, a swing at strike three was a chase worth seeing. */
const CHASED = 0.5;
/** Farther out than this nobody argues, whatever it looked like. */
const FARTHEST = 0.6;
/** Late, or with somebody in scoring position, an ordinary pitch can be worth a breakdown. */
const OFTEN = { tense: 0.28, usual: 0.05 };

const outsideBy = ({ x, y }: PlateSpot): number => {
  const [dx, dy] = [Math.abs(x) - 1, Math.abs(y) - 1];
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
};

/** The side a pitch missed on or came nearest to. `x` grows toward first base. */
export const edgeOf = ({ x, y }: PlateSpot, side: "L" | "R"): CloseLook["edge"] => {
  if (Math.abs(y) > Math.abs(x)) return y > 0 ? "high" : "low";
  return x > 0 === (side === "L") ? "inside" : "outside";
};

const impressionOf = (off: number): Impression =>
  Math.abs(off) < TOO_CLOSE ? "unsure" : off > 0 ? "ball" : "strike";

const isTense = ({ before }: PitchEvent): boolean =>
  before.strikes === 2 ||
  before.balls === 3 ||
  (before.inning >= 7 && Math.abs(before.score[0] - before.score[1]) <= 2) ||
  before.baseLayout[1] > 0 ||
  before.baseLayout[2] > 0;

/** Same pitch, same answer, on any device and however often it is asked. */
const judge = (event: PitchEvent): CloseLook | null => {
  const { recorded, outcome, result, before, seq } = event;
  // Only the new engine keeps the spot apart from the call. Without that nobody can be wrong.
  if (!recorded || event.endsGame) return null;
  const { spot } = recorded.flight;
  const off = outsideBy(spot);
  const side = event.after.atBatPitches?.at(-1)?.batterSide === "L" ? "L" : "R";
  const vary = cosmeticFor(`close:${before.gameInstanceId ?? ""}:${seq}`);
  const sees = () => off + ((vary.next() + vary.next() + vary.next()) * 2 - 3) * EYE;
  const [walt, josie] = [sees(), sees()];
  const look = {
    truth: off > 0 ? "ball" : "strike",
    edge: edgeOf(spot, side),
    off,
    walt: impressionOf(walt),
    josie: impressionOf(josie),
  } as const;

  if (recorded.call === "swingingStrike")
    return result === "strikeout" && off >= CHASED && recorded.swing.swing === true
      ? { ...look, level: "breakdown", about: "chase", called: "strike" }
      : null;
  if (recorded.call !== "ball" && recorded.call !== "calledStrike") return null;
  if (outcome === "intentional_walk" || off > FARTHEST) return null;

  const called = recorded.call === "ball" ? "ball" : "strike";
  const doubted = [look.walt, look.josie].some((one) => one !== "unsure" && one !== called);
  if (!doubted && Math.min(Math.abs(walt), Math.abs(josie)) > CLOSE) return null;
  const big =
    result !== null ||
    vary.chance(isTense(event) ? OFTEN.tense * (doubted ? 1 : 0.4) : OFTEN.usual);
  return { ...look, level: big ? "breakdown" : "glance", about: "call", called };
};

const known = new WeakMap<PlayEvent, CloseLook | null>();

/** What the announcers make of a pitch, or null when there is nothing to discuss. */
export const closeLookOf = (event: PlayEvent): CloseLook | null => {
  if (event.kind !== "pitch") return null;
  if (!known.has(event)) known.set(event, judge(event));
  return known.get(event) ?? null;
};
