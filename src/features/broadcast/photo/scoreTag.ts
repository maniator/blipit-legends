import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import type { TeamPair } from "@feat/broadcast/components/teamInk";
import { inkOn } from "@feat/broadcast/components/teamInk";
import { theme } from "@shared/theme";

const { colors, fonts } = theme;
const FAINT = "rgba(255, 255, 255, 0.28)";

/** Measurements for a tag whose rows are 40 high; everything scales with the picture. */
const ROW = 40;
const PAD = 12;
const NAME = 76;
const SCORE = 52;
const SITUATION = 128;
const FINAL = 92;

export interface TagBox {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
}

/** Top left, where a telecast has it, and as large on an upright phone as on a wide screen. */
export const tagBox = (width: number, height: number, final: boolean): TagBox => {
  const scale = Math.min(width / 640, height / 360, (Math.min(width, height) / 360) * 0.75);
  const margin = Math.min(width, height) * 0.04;
  return {
    x: margin,
    y: margin,
    width: (NAME + SCORE + (final ? FINAL : SITUATION)) * scale,
    height: ROW * 2 * scale,
    scale,
  };
};

/** Paints the score and the situation into a corner of a picture. */
export const drawScoreTag = (
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  view: ScorebugView,
  teams: TeamPair,
): void => {
  const box = tagBox(size.width, size.height, view.final);
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.scale, box.scale);
  const write = (text: string, px: number, x: number, y: number, room: number, color: string) => {
    ctx.font = `800 ${px}px ${fonts.sans}`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, room);
  };
  ctx.textBaseline = "middle";
  ctx.fillStyle = colors.bgDecisionOverlay;
  ctx.fillRect(0, 0, box.width / box.scale, box.height / box.scale);

  teams.forEach(({ abbreviation, primary }, row) => {
    const middle = ROW * (row + 0.5) + 1;
    ctx.fillStyle = primary;
    ctx.fillRect(0, ROW * row, NAME + SCORE, ROW);
    ctx.textAlign = "left";
    write(abbreviation, 24, PAD, middle, NAME - PAD, inkOn(primary));
    ctx.textAlign = "right";
    write(String(view.score[row]), 28, NAME + SCORE - PAD, middle, SCORE - PAD, inkOn(primary));
  });

  const left = NAME + SCORE;
  const white = colors.textPrimary;
  if (view.final) {
    ctx.textAlign = "center";
    write("FINAL", 24, left + FINAL / 2, ROW, FINAL - PAD, white);
    ctx.restore();
    return;
  }
  ctx.textAlign = "left";
  write(`${view.half === 0 ? "▲" : "▼"} ${view.inning}`, 22, left + PAD, ROW / 2 + 2, 50, white);
  write(`${view.balls}-${view.strikes}`, 22, left + PAD, ROW * 1.5, 50, white);

  const spots = [
    [104, 28],
    [89, 13],
    [74, 28],
  ];
  spots.forEach(([x, y], base) => {
    ctx.save();
    ctx.translate(left + x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = view.bases[base].occupied ? colors.accentBright : FAINT;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
  });
  for (let out = 0; out < 3; out++) {
    ctx.beginPath();
    ctx.arc(left + 73 + out * 16, ROW * 1.5, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = out < view.outs ? colors.accentPrimary : FAINT;
    ctx.fill();
  }
  ctx.restore();
};
