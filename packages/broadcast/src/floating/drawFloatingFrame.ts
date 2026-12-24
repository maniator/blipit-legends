import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import type { TeamPair } from "@feat/broadcast/components/teamInk";
import { inkOn } from "@feat/broadcast/components/teamInk";
import type { DecisionType } from "@feat/gameplay/context/index";
import { theme } from "@shared/theme";

export interface FloatingInfo {
  view: ScorebugView;
  teams: TeamPair;
  /** The decision the viewer has to go back to the game to answer. */
  decision: DecisionType | null;
  paused: boolean;
  replaying: boolean;
}

export interface Size {
  width: number;
  height: number;
}

const { colors, fonts } = theme;

/** Long edge in pixels. The window is small, and every extra pixel costs battery. */
const LONG_EDGE = 640;

/**
 * Size of the floating video. Always widescreen, whatever the shape of the page: phones do not
 * reliably give an upright video an upright window, and Chrome on Android stretches to fit.
 */
export const FLOATING_SIZE: Readonly<Size> = { width: LONG_EDGE, height: (LONG_EDGE * 9) / 16 };

/** Size to lay the picture out at so that it looks right in a window of this shape. */
export const layoutFor = (shown: Size): Size => {
  const aspect = shown.width / shown.height;
  if (!Number.isFinite(aspect) || aspect <= 0) return FLOATING_SIZE;
  return aspect >= 1
    ? { width: LONG_EDGE, height: Math.round(LONG_EDGE / aspect) }
    : { width: Math.round(LONG_EDGE * aspect), height: LONG_EDGE };
};

/** The part of `source` that fills `target` without stretching: [x, y, width, height]. */
export const coverCrop = (source: Size, target: Size): [number, number, number, number] => {
  const scale = Math.max(target.width / source.width, target.height / source.height);
  const width = target.width / scale;
  const height = target.height / scale;
  return [(source.width - width) / 2, (source.height - height) / 2, width, height];
};

const QUESTIONS: Record<DecisionType["kind"], string> = {
  steal: "steal?",
  bunt: "bunt?",
  count30: "3-0 count",
  count02: "0-2 count",
  ibb: "walk him?",
  ibb_or_steal: "walk or steal?",
  pinch_hitter: "pinch hitter?",
  defensive_shift: "shift?",
};

export const yourCall = (decision: DecisionType): string =>
  `Your call: ${QUESTIONS[decision.kind]}`;

/** Text across the top, most urgent first. */
export const floatingNotice = (info: FloatingInfo): string | null => {
  if (info.decision) return yourCall(info.decision);
  if (info.replaying) return "Replay";
  return info.paused && !info.view.final ? "Paused" : null;
};

/** Sized to stay readable when the window is only a couple of hundred pixels wide. */
const TEXT = 36;
const BAR = 64;
const PAD = 14;

type Part = { width: number; draw: (x: number) => void };

/** Paints the score strip and any notice over a picture already on the canvas. */
export const drawFloatingGraphics = (
  ctx: CanvasRenderingContext2D,
  size: Size,
  info: FloatingInfo,
): void => {
  const { view, teams } = info;
  const top = size.height - BAR;
  const middle = top + BAR / 2;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `800 ${TEXT}px ${fonts.sans}`;

  const text = (value: string, color: string): Part => ({
    width: ctx.measureText(value).width + PAD * 2,
    draw: (x) => {
      ctx.fillStyle = color;
      ctx.fillText(value, x + PAD, middle);
    },
  });
  const team = (index: 0 | 1): Part => {
    const { abbreviation, primary } = teams[index];
    const label = text(`${abbreviation} ${view.score[index]}`, inkOn(primary));
    return {
      width: label.width,
      draw: (x) => {
        ctx.fillStyle = primary;
        ctx.fillRect(x, top, label.width, BAR);
        label.draw(x);
      },
    };
  };
  const bases: Part = {
    width: 78,
    draw: (x) => {
      const spots = [
        [56, 9],
        [39, -8],
        [22, 9],
      ];
      spots.forEach(([dx, dy], i) => {
        ctx.save();
        ctx.translate(x + dx, middle + dy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = view.bases[i].occupied ? colors.accentBright : "rgba(255, 255, 255, 0.28)";
        ctx.fillRect(-9, -9, 18, 18);
        ctx.restore();
      });
    },
  };
  const outs: Part = {
    width: 76,
    draw: (x) => {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + 14 + i * 22, middle, 8, 0, Math.PI * 2);
        ctx.fillStyle = i < view.outs ? colors.accentPrimary : "rgba(255, 255, 255, 0.28)";
        ctx.fill();
      }
    },
  };
  const half = view.half === 0 ? "▲" : "▼";
  const white = colors.textPrimary;
  const parts = [
    team(0),
    team(1),
    ...(view.final
      ? [text("Final", white)]
      : [
          text(`${half}${view.inning}`, white),
          bases,
          text(`${view.balls}-${view.strikes}`, white),
          outs,
        ]),
  ];

  ctx.fillStyle = colors.bgDecisionOverlay;
  ctx.fillRect(0, top, size.width, BAR);
  ctx.save();
  // Long names and extra innings squeeze the strip instead of running off it.
  const total = parts.reduce((sum, part) => sum + part.width, 0);
  ctx.scale(Math.min(1, size.width / total), 1);
  let x = 0;
  for (const part of parts) {
    part.draw(x);
    x += part.width;
  }
  ctx.restore();

  const notice = floatingNotice(info);
  if (!notice) return;
  ctx.fillStyle = info.decision ? colors.accentPrimary : colors.bgDecisionOverlay;
  ctx.fillRect(0, 0, size.width, BAR);
  ctx.fillStyle = info.decision ? colors.btnPrimaryText : white;
  ctx.textAlign = "center";
  ctx.fillText(notice, size.width / 2, BAR / 2, size.width - PAD * 2);
};
