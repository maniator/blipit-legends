import type { Food } from "./foods/types";
import { drawCap } from "./parts/cap";
import { drawEyes, type Mood } from "./parts/eyes";
import { drawHoleMouth, drawMouth, type MouthKind } from "./parts/mouths";
import { oval, type Pen } from "./pen/Pen";
import type { Pose } from "./poses/types";
import type { Look } from "./types";

export interface Figure {
  food: Food;
  pose: Pose;
  /** These win over the face of the pose. */
  mood?: Mood;
  mouth?: MouthKind;
  freckles?: boolean;
  crown?: string;
  brim?: string;
}

const drawFreckles = (pen: Pen, { face: { x, y, scale } }: Food): void =>
  pen.place({ x, y, scale }, () => {
    for (const side of [1, -1]) {
      for (const [freckleX, freckleY] of [
        [14.6, 3],
        [17.4, 5],
        [15, 7],
      ]) {
        pen.fill(oval(side * freckleX, freckleY, 1.1), pen.colors.doughShade);
      }
    }
  });

const drawHead = (pen: Pen, look: Look, figure: Figure): void => {
  const { colors, small } = pen;
  const { food, pose, crown = colors.main, brim = colors.accent } = figure;
  const { x, y, scale } = food.face;
  const mouth = figure.mouth ?? pose.mouth;
  const mouthScale = scale * (food.mouthScale ?? 1) * (small ? 1.05 : 1);

  food.draw(pen);
  drawEyes(pen, {
    x,
    y: y - 5,
    scale: scale * (small ? 1.1 : 1),
    mood: figure.mood ?? pose.mood,
    skin: colors[food.skin],
    look: pose.look,
    gap: food.eyeGap,
  });
  if (food.mouthInHole) {
    drawHoleMouth(pen, mouth, { x, y: y + 12.4, scale: mouthScale });
  } else {
    const mouthX = x + (pose.mouthShift ?? 0);
    drawMouth(pen, mouth, { x: mouthX, y: y + (food.mouthDrop ?? 8.6), scale: mouthScale });
  }
  if (figure.freckles && !small) drawFreckles(pen, food);
  if (food.capScale) {
    const { letter } = look;
    drawCap(pen, { ...food.top, scale: food.capScale, turn: -7, crown, brim, letter });
  }
};

/** A food or a baseball item with a face, arms and legs. The small logo shows only the head. */
export const drawFigure = (pen: Pen, look: Look, figure: Figure): void => {
  const { food, pose } = figure;
  if (pen.small) {
    if (pose.hasEars && !food.capScale) pose.drawBehind?.(pen, food);
    pen.place({ stretch: food.stretchWhenSmall }, () => drawHead(pen, look, figure));
    return;
  }
  pen.place({ turn: pose.lean }, () => {
    pose.drawBehind?.(pen, food);
    drawHead(pen, look, figure);
    pose.drawInFront(pen, food);
  });
};
