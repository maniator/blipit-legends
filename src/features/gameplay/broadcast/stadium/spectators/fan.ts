/** Straight leg bind pose in metres. The chair and terrace are world-space
 * constraints, independent of each spectator's size. */
export const kneeY = 0.09;
export const ankleY = kneeY - 0.385;
export const seatHeight = 0.445;

/** Fans face +Z, with their left arm on the +X side. */
export const Joint = {
  Body: 0,
  Head: 1,
  LeftArm: 2,
  LeftForearm: 3,
  RightArm: 4,
  RightForearm: 5,
  LeftThigh: 6,
  LeftShin: 7,
  RightThigh: 8,
  RightShin: 9,
  LeftFoot: 10,
  RightFoot: 11,
  Sign: 12,
  Prop: 13,
} as const;

export const Tint = {
  Fixed: 0,
  Skin: 1,
  Hair: 2,
  Shirt: 3,
  Pants: 4,
  Accent: 5,
  Team: 6,
  Shoes: 7,
} as const;

export interface FanStyle {
  seed: number;
  age: "child" | "teen" | "adult" | "senior";
  sex: "male" | "female";
  build: "slim" | "average" | "heavy" | "athletic";
  hair: "short" | "long" | "bob" | "curls" | "ponytail" | "bald";
  beard: "none" | "beard" | "moustache";
  cap: boolean;
  shades: boolean;
  shirt: "jersey" | "tee" | "hoodie" | "jacket";
  pants: "shorts" | "jeans";
  prop: "none" | "drink" | "popcorn" | "foam" | "glove" | "phone" | "sign";
  team: "home" | "away" | "neutral";
}
