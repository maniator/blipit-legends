import type { Path } from "../pen/geometry";
import { mirrored, oval, type Pen } from "../pen/Pen";
import type { Look } from "../types";
import { drawEyes, type Mood } from "./eyes";

interface FaceOptions {
  mood?: Mood;
  /** Height of the eyes. */
  y?: number;
  ears?: boolean;
  shape?: Path;
}

const SKIN_TONES = [
  { skin: "#f2c79a", shade: "#d99f6c" },
  { skin: "#c98a55", shade: "#a76a3a" },
  { skin: "#8a5634", shade: "#6b3f25" },
];

const FACE_SHAPE = mirrored("50,18 68,22 78,36 79,56 72,76 60,88 50,90");

/** A person's face to put a hat and a beard on. */
export const drawFace = (pen: Pen, look: Look, options: FaceOptions = {}): void => {
  const { mood = "mad", y = 48, ears = true, shape = FACE_SHAPE } = options;
  const { skin, shade } = look.pick("skin", SKIN_TONES);
  if (ears) {
    pen.bothSides(() => {
      pen.outline(oval(80, y + 4, 7, 9), skin);
      pen.fill(oval(80, y + 5, 3, 4.4), shade);
    });
  }
  pen.outline(shape, skin);
  pen.inside(shape, () => pen.fill("0,0! 36,0! 28,30 28,60 42,96! 0,96!", shade));
  drawEyes(pen, { x: 50, y, scale: 1.05, mood, skin, gap: 9.4, look: [1, 0] });
  pen.inked("50,49 56,56 59,62 53,67 45,66 42,61", skin);
};
