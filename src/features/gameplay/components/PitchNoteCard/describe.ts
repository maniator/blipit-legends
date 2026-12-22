import type { PitchNote } from "@feat/gameplay/context/newEngine";

/** Inches from the middle of the strike zone to its edge: the plate with the ball's own width. */
export const ACROSS = 10;
/** Half the way from the knees to the chest of a batter of six feet, as in the 3D picture. */
export const UP = 9.5;

const inches = (n: number): string => `${Math.abs(n)} in.`;
/** From one spot to another in whole inches, as the catcher sees it. */
const inchesFrom = (from: PitchNote["seen"], to: PitchNote["seen"]) => ({
  up: Math.round((to.y - from.y) * UP),
  right: Math.round((to.x - from.x) * ACROSS),
});

const apart = (from: PitchNote["seen"], to: PitchNote["seen"]): string => {
  const { up, right } = inchesFrom(from, to);
  const parts = [
    up !== 0 && `${inches(up)} ${up > 0 ? "higher" : "lower"}`,
    right !== 0 && `${inches(right)} farther ${right > 0 ? "right" : "left"}`,
  ].filter(Boolean);
  return parts.join(" and ") || "right where it seemed to";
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
  const { up, right } = inchesFrom(crossed, aim);
  const parts = [
    up !== 0 && `${inches(up)} ${up > 0 ? "over" : "under"}`,
    right !== 0 && `${inches(right)} ${right > 0 ? "right of" : "left of"}`,
  ].filter(Boolean);
  return `Swung ${when}, ${parts.length > 0 ? `${parts.join(" and ")} the ball` : "right at the ball"}.`;
};

/** One pitch in words, from what the batter saw to what came of it. */
export const describePitch = (note: PitchNote): { looked: string; swung: string; end: string } => {
  const { offTheBat } = note;
  const flight = offTheBat
    ? `, ${offTheBat.milesPerHour} mph off the bat, ${Math.abs(offTheBat.degreesUp)}° ${
        offTheBat.degreesUp < 0 ? "down" : "up"
      }`
    : "";
  return {
    looked: `Looked like a ${inZone(note.seen) ? "strike" : "ball"}. Crossed ${apart(note.seen, note.crossed)}.`,
    swung: swingLine(note),
    end: `${RESULTS[note.result]}${flight}.`,
  };
};
