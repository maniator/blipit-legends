import type { PitchNote } from "@feat/gameplay/context/newEngine";

/** Inches from the middle of the strike zone to its edge, with the ball's own width. */
export const ACROSS = 10;
export const UP = 13;
/** Below this nobody could tell. */
const LEAST = 1;

const inches = (n: number): string => `${Math.round(Math.abs(n))} in.`;

/** Where one spot is from another, as the catcher sees it. Null when it is as good as the same. */
const apart = (from: PitchNote["seen"], to: PitchNote["seen"]): string | null => {
  const up = (to.y - from.y) * UP;
  const right = (to.x - from.x) * ACROSS;
  const parts = [
    Math.abs(up) >= LEAST && `${inches(up)} ${up > 0 ? "higher" : "lower"}`,
    Math.abs(right) >= LEAST && `${inches(right)} farther ${right > 0 ? "right" : "left"}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" and ") : null;
};

const RESULTS: Record<PitchNote["result"], string> = {
  ball: "Ball",
  calledStrike: "Called strike",
  swingingStrike: "Swing and a miss",
  foul: "Foul ball",
  inPlay: "In play",
  hitBatter: "Hit the batter",
};

const inZone = ({ x, y }: PitchNote["seen"]): boolean => Math.abs(x) <= 1 && Math.abs(y) <= 1;

const swingLine = ({ swing, crossed }: PitchNote): string => {
  if (!swing) return "Let it go.";
  if (swing.bunt) return "Tried to bunt.";
  const { lateMs, aim } = swing;
  const when =
    lateMs === 0
      ? "right on time"
      : `${Math.abs(lateMs)} thousandths of a second ${lateMs > 0 ? "late" : "early"}`;
  const miss = Math.round((aim.y - crossed.y) * UP);
  const where =
    miss === 0 ? "level with the ball" : `${inches(miss)} ${miss > 0 ? "over" : "under"} the ball`;
  return `Swung ${when}, ${where}.`;
};

/** One pitch in words, from what the batter saw to what came of it. */
export const describePitch = (note: PitchNote): { looked: string; swung: string; end: string } => {
  const moved = apart(note.seen, note.crossed);
  const { offTheBat } = note;
  const flight = offTheBat
    ? `, ${offTheBat.milesPerHour} mph off the bat, ${Math.abs(offTheBat.degreesUp)}° ${
        offTheBat.degreesUp < 0 ? "down" : "up"
      }`
    : "";
  return {
    looked: `Looked like a ${inZone(note.seen) ? "strike" : "ball"}. Crossed ${
      moved ?? "right where it seemed to"
    }.`,
    swung: swingLine(note),
    end: `${RESULTS[note.result]}${flight}.`,
  };
};
