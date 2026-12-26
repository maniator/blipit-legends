import type { LogoTeam } from "../types";
import { roundTo } from "./art";
import { boundsOf } from "./bounds";
import type { PaleCloth } from "./capColors";
import { composeCap } from "./capPicture";
import { render } from "./render";

const SIZE = 100;
const OUTLINE_WIDTH = 2.3;
const MARGIN = 1.2 + OUTLINE_WIDTH;
const MAX_ENLARGEMENT = 1.12;

/**
 * The team's initial built together with what it is named after, as SVG to put on a cap, or on cloth
 * of another color.
 */
export const drawCapLetter = (team: LogoTeam, paleCloth?: PaleCloth): string => {
  const { art, colors } = composeCap(team, paleCloth);
  const { left, top, right, bottom } = boundsOf(art);
  const scale = Math.min(
    MAX_ENLARGEMENT,
    (SIZE - 2 * MARGIN) / Math.max(right - left, bottom - top),
  );
  const x = roundTo(SIZE / 2 - (scale * (left + right)) / 2);
  const y = roundTo(SIZE / 2 - (scale * (top + bottom)) / 2);
  const picture = render(art, {
    outline: colors.outline,
    outlineWidth: OUTLINE_WIDTH / scale,
    scale: 1,
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><g transform="translate(${x} ${y}) scale(${roundTo(scale)})" stroke-linejoin="round" stroke-linecap="round">${picture}</g></svg>`;
};
