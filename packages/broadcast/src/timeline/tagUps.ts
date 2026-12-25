import type { PitchEvent, RunnerMove } from "@feat/gameplay/context/playEvents";

/** What runners do on a ball caught in the air. */

const CAUGHT: ReadonlySet<PitchEvent["result"]> = new Set([
  "fly_out",
  "line_out",
  "pop_out",
  "sacrifice_fly",
]);

export const isCaught = ({ result }: PitchEvent): boolean => CAUGHT.has(result);

const isInTheAir = ({ contact }: PitchEvent): boolean =>
  contact !== null && !["weak_grounder", "hard_grounder", "bunt"].includes(contact);

export const tookABase = ({ from, to }: RunnerMove): boolean =>
  typeof from === "number" && typeof to === "number" && to > from;

/** Did a runner tag up and take a base on a catch? */
export const isTagUp = (event: PitchEvent): boolean =>
  isCaught(event) && event.moves.some(tookABase);

/**
 * The runner that a caught ball cost, also a low liner that counts as a ground ball. A run is the
 * bigger news, and nobody has words for three outs at once.
 */
export const lostOnFly = (event: PitchEvent): RunnerMove | undefined =>
  (isInTheAir(event) || isCaught(event)) && event.outs === 2 && event.runs === 0
    ? event.moves.find(({ from, to }) => typeof from === "number" && to === "out")
    : undefined;

/** Was a runner thrown out on his way after the catch, and not off the base he had? */
export const isThrownOutTagging = (event: PitchEvent): boolean => {
  const out = lostOnFly(event);
  if (typeof out?.from !== "number") return false;
  if (out.outAt !== undefined) return out.outAt !== out.from;
  // One tagged short of the next base has no base to his name. The throw went ahead of him.
  const own = out.from + 1;
  const steps = event.recorded?.steps ?? [];
  return (
    steps.some((step) => step.type === "out" && step.out.how === "tag") &&
    steps.some((step) => step.type === "threw" && typeof step.to === "number" && step.to > own)
  );
};

/** Does somebody run on the catch, whatever comes of it? */
export const isRunOnCatch = (event: PitchEvent): boolean =>
  isTagUp(event) || (isCaught(event) && event.runs > 0) || isThrownOutTagging(event);

/** The base that the lead runner leaves on the catch, or null when nobody runs. */
export const leadOnCatch = (event: PitchEvent): 0 | 1 | 2 | null => {
  if (!isRunOnCatch(event)) return null;
  const left = event.moves.flatMap(({ from, to }) =>
    typeof from === "number" && to !== from ? [from] : [],
  );
  return left.length ? (Math.max(...left) as 0 | 1 | 2) : null;
};
