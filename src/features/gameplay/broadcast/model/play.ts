import type { BroadcastPlay, BroadcastSnapshot } from "./types";

/**
 * The latest structured event already contains its authoritative outcome and
 * exact pre/post state (including when React batches a substitution and pitch).
 * Never read, interpret, or classify the wording of a play-by-play announcement.
 */
export function deriveBroadcastPlay(
  previous: BroadcastSnapshot | null,
  current: BroadcastSnapshot,
): BroadcastPlay | null {
  const event = current.event;
  if (
    !previous ||
    !event ||
    previous.gameId !== current.gameId ||
    previous.event?.sequence === event.sequence ||
    previous.gameOver ||
    event.after.gameId !== current.gameId ||
    event.after.pitchKey !== current.pitchKey ||
    event.after.inning !== current.inning ||
    event.after.atBat !== current.atBat ||
    event.before.teams.some((team, index) => team !== current.teams[index])
  )
    return null;

  const { before, after, outcome, sequence } = event;
  return {
    eventKey: `${after.gameId ?? after.teams.join(":")}:${sequence}`,
    before,
    after,
    kind: outcome.kind,
    pitchType: "pitchType" in outcome ? outcome.pitchType : undefined,
    contact: "contact" in outcome ? outcome.contact : "fly",
    swung: "contact" in outcome || ("swung" in outcome && outcome.swung),
    bunt: "bunt" in outcome ? outcome.bunt : undefined,
    sacrificeBunt: "sacrificeBunt" in outcome ? outcome.sacrificeBunt : undefined,
    forceBase: "forceBase" in outcome ? outcome.forceBase : undefined,
    halfChanged: before.inning !== after.inning || before.atBat !== after.atBat,
    walkOff:
      !before.gameOver &&
      after.gameOver &&
      before.atBat === 1 &&
      before.inning >= 9 &&
      after.score[1] > before.score[1] &&
      after.score[1] > after.score[0],
    intentionalWalk: outcome.kind === "walk" && outcome.intentional,
    stealBase: "targetBase" in outcome ? outcome.targetBase : undefined,
  };
}

/** At Fast/Instant the renderer settles with the latest state and builds no animation queue. */
export const broadcastPlayDuration = (speed: number): number =>
  speed <= 150 || !Number.isFinite(speed) ? 0 : Math.min(speed * 0.96, 4200);
