import type { ScoreboardSnapshot } from "@feat/gameplay/broadcast/model/graphics";
import type { FrameOutput } from "@feat/gameplay/broadcast/renderer";
import { theme } from "@shared/theme";

import { CAPTURE_SCALE, FIELD_HEIGHT, SCORE_HEIGHT, WIDTH } from "./layout";

export type Score = Pick<
  ScoreboardSnapshot,
  | "teamLabels"
  | "teamAbbreviations"
  | "score"
  | "inning"
  | "atBat"
  | "balls"
  | "strikes"
  | "outs"
  | "gameOver"
  | "liveResult"
> & { bases: boolean[] };

export type Status = "LIVE" | "PAUSED" | "DECIDE" | "REPLAY";

const { colors, fonts, fontSizes } = theme;
const sides = [0, 1] as const;
const countLabels = ["B", "S", "O"];
const countColors = [colors.bsoBall, colors.bsoStrike, colors.bsoOut];
const countNames = ["ball", "strike", "out"];
const statusLabels: Record<Status, string> = {
  LIVE: "",
  REPLAY: ", Replay",
  PAUSED: ", Paused",
  DECIDE: ", Decision needed · Return to game",
};

function teamCodes(score: Score, names: string[]) {
  const short = (name: string) => name.slice(0, 3).toUpperCase();
  const codes = sides.map((i) => score.teamAbbreviations?.[i]?.trim() || short(names[i]));
  if (codes[0] !== codes[1]) return codes;
  // Older saves may only have full names, including two clubs from one city.
  const clubs = names.map((name) => short(name.split(/\s+/).at(-1) ?? name));
  return clubs[0] === clubs[1] ? ["AWY", "HME"] : clubs;
}

/** A dedicated score rail outside the picture preserves the action, even in
 * a small Android system window. Coordinates are logical pixels at 2x. */
function drawScore(
  ctx: CanvasRenderingContext2D,
  { score, status }: { score: Score; status: Status },
) {
  ctx.fillStyle = colors.bgGame;
  ctx.fillRect(0, 0, WIDTH, SCORE_HEIGHT);
  ctx.textBaseline = "middle";
  ctx.font = `bold ${fontSizes.f20} ${fonts.sans}`;
  const names = sides.map((side) => {
    const label = score.teamLabels[side]?.trim();
    return !label || /^(?:ct_|custom:)/i.test(label) ? (side ? "Home" : "Away") : label;
  });
  const codes = teamCodes(score, names);
  for (const side of sides) {
    const y = 12 + side * 22;
    ctx.textAlign = "left";
    ctx.fillStyle = colors.textPrimary;
    ctx.fillText(codes[side], 7, y, 42);
    ctx.textAlign = "right";
    ctx.fillStyle = colors.textScore;
    ctx.fillText(String(score.score[side]), 77, y, 25);
    if (!score.gameOver && score.atBat === side) {
      ctx.fillStyle = colors.accentPrimary;
      ctx.fillRect(0, y - 9, 3, 18);
    }
  }
  ctx.textAlign = "center";
  ctx.font = `bold ${fontSizes.xl} ${fonts.sans}`;
  ctx.fillStyle = colors.textScoreHeader;
  const inning = score.gameOver ? "FINAL" : `${score.atBat ? "BOT" : "TOP"} ${score.inning}`;
  const deciding = status === "DECIDE";
  ctx.fillText(inning, 119, deciding ? 34 : 13, 67);
  if (deciding) {
    // Keep team rows and occupied bases in place during a manager prompt.
    ctx.fillStyle = colors.accentBright;
    ctx.fillRect(84, 0, 165, 23);
    ctx.fillStyle = colors.btnPrimaryText;
    ctx.fillText("Return to decide", 166, 12, 159);
  } else if (!score.gameOver || status === "REPLAY") {
    ctx.fillStyle = status === "LIVE" ? colors.statusSuccess : colors.accentBright;
    ctx.fillText(status, 119, 34, 67);
  }
  const scoreText = `${names[0]} ${score.score[0]}, ${names[1]} ${score.score[1]}, ${inning}`;
  const suffix = score.gameOver && status === "PAUSED" ? "" : statusLabels[status];
  if (score.liveResult && !deciding) {
    const { label, title, detail } = score.liveResult;
    ctx.fillStyle = colors.accentBright;
    ctx.fillText(label.toUpperCase(), 236, 13, 154);
    ctx.fillStyle = colors.textPrimary;
    ctx.fillText(title, 236, 34, 154);
    ctx.canvas.setAttribute("aria-label", `${scoreText}, ${label}, ${title}, ${detail}${suffix}`);
    return;
  }
  const count = [score.balls, score.strikes, score.outs];
  for (const [index, value] of count.entries()) {
    const x = 171 + index * 30;
    ctx.font = `bold ${fontSizes.xl} ${fonts.sans}`;
    ctx.fillStyle = countColors[index];
    if (deciding) {
      ctx.fillText(`${countLabels[index]}${value}`, x, 34, 28);
      continue;
    }
    ctx.fillText(countLabels[index], x, 12);
    ctx.fillStyle = colors.textPrimary;
    ctx.font = `bold ${fontSizes.f20} ${fonts.sans}`;
    ctx.fillText(String(value), x, 33, 24);
  }
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(304 - i * 20, i === 1 ? 13 : 31);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = score.bases[i] ? colors.accentBright : colors.textScoreDim;
    ctx.fillRect(-7, -7, 14, 14);
    if (!score.bases[i]) {
      ctx.fillStyle = colors.bgGame;
      ctx.fillRect(-5, -5, 10, 10);
    }
    ctx.restore();
  }
  const occupied = score.bases.flatMap((v, i) => (v ? [i + 1] : []));
  const counts = count
    .map((value, index) => `${value} ${countNames[index]}${value === 1 ? "" : "s"}`)
    .join(", ");
  ctx.canvas.setAttribute(
    "aria-label",
    `${scoreText}, ${counts}, ${occupied.length ? "runners on " + occupied.join(", ") : "bases empty"}${suffix}`,
  );
}

export function createPicture(onError: () => void) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Live baseball broadcast");
  canvas.width = WIDTH * CAPTURE_SCALE;
  canvas.height = (FIELD_HEIGHT + SCORE_HEIGHT) * CAPTURE_SCALE;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return null;
  ctx.scale(CAPTURE_SCALE, CAPTURE_SCALE);
  let last: ScoreboardSnapshot | undefined;
  let score: Score | undefined;
  let status: Status = "LIVE";
  const setScore = (current: Score) => {
    score = current;
    drawScore(ctx, { score, status });
  };
  const setStatus = (value: Status) => {
    if (value === status) return;
    status = value;
    if (score) drawScore(ctx, { score, status });
  };
  const draw3D: FrameOutput = (source, snapshot) => {
    try {
      const scale = Math.min(WIDTH / source.width, FIELD_HEIGHT / source.height);
      const width = source.width * scale,
        height = source.height * scale;
      ctx.fillStyle = colors.bgVoid;
      ctx.fillRect(0, SCORE_HEIGHT, WIDTH, FIELD_HEIGHT);
      ctx.drawImage(
        source,
        (WIDTH - width) / 2,
        SCORE_HEIGHT + (FIELD_HEIGHT - height) / 2,
        width,
        height,
      );
      if (snapshot === last) return;
      last = snapshot;
      setScore({
        ...snapshot,
        bases: [1, 2, 3].map((base) =>
          snapshot.players.some((p) => p.role === "runner" && p.base === base),
        ),
      });
    } catch {
      // A lost capture never takes down the source renderer or its cues.
      onError();
    }
  };
  const drawFrame = () => {
    if (score) return drawScore(ctx, { score, status });
    ctx.fillStyle = colors.bgGame;
    ctx.fillRect(0, 0, WIDTH, FIELD_HEIGHT + SCORE_HEIGHT);
    ctx.fillStyle = colors.textBody;
    ctx.font = `bold ${fontSizes.display} ${fonts.sans}`;
    ctx.textAlign = "center";
    ctx.fillText("Opening broadcast…", WIDTH / 2, (FIELD_HEIGHT + SCORE_HEIGHT) / 2);
  };
  drawFrame();
  return { canvas, ctx, setScore, setStatus, draw3D, drawFrame };
}
export type Picture = NonNullable<ReturnType<typeof createPicture>>;
