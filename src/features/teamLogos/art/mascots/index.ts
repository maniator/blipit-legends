import type { LogoTeam, LogoVariant } from "../types";
import { baseballFigure } from "./baseballFigure";
import { type Character, CHARACTERS } from "./characters";
import { chooseMascot, type Mascot } from "./chooseMascot";
import { drawFigure } from "./drawFigure";
import { BASEBALL_ITEMS, FOODS } from "./foods/foods";
import { createLook } from "./look";
import { drawBall, drawBat } from "./parts/gear";
import { createPalette } from "./pen/palette";
import { Pen } from "./pen/Pen";
import { renderSvg } from "./pen/renderSvg";
import { catcher, pitcher, slugger } from "./poses/ballplayers";
import type { Look } from "./types";

export { mascotIdOf } from "./chooseMascot";

/** Some symmetric heads get crossed bats or a ball, so that two teams of Bears differ. */
const drawCharacter = (pen: Pen, look: Look, { draw, symmetric }: Character): void => {
  const extra = symmetric && !pen.small ? look.chance("back") : 0;
  if (extra >= 0.42 && extra < 0.72) {
    drawBat(pen, { x: 2, y: 104, length: 142, turn: 45 });
    drawBat(pen, { x: 98, y: 104, length: 142, turn: -45 });
  }
  draw(pen, look);
  if (extra >= 0.72) drawBall(pen, { x: 86, y: 88, radius: 15, turn: 25 });
};

const draw = (pen: Pen, look: Look, mascot: Mascot): void => {
  if (mascot.type === "character") {
    drawCharacter(pen, look, mascot.character);
  } else if (mascot.type === "food") {
    const pose = mascot.pose ?? look.pick("pose", [slugger, pitcher, catcher]);
    drawFigure(pen, look, { food: mascot.food, pose });
  } else {
    drawFigure(pen, look, baseballFigure(look, pen.colors, mascot));
  }
};

/** The team's mascot as SVG markup, always the same for the same team. */
export const drawMascot = (team: LogoTeam, variant: LogoVariant): string => {
  const pen = new Pen(createPalette(team.colors), variant !== "full");
  draw(pen, createLook(team), chooseMascot(team));
  return renderSvg(pen, variant);
};

/** Every mascot a player can pick for a team. */
export const MASCOT_OPTIONS: readonly { id: string; label: string }[] = Object.entries({
  ...CHARACTERS,
  ...FOODS,
  ...BASEBALL_ITEMS,
})
  .map(([id, { label }]) => ({ id, label }))
  .sort((a, b) => (a.label < b.label ? -1 : 1));
