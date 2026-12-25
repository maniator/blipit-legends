/**
 * The studio's own signs, in the real logos of its games. Their boards have fixed places in every
 * park, unlike the made-up sponsors'. Sources and licenses: `docs/broadcast/assets.md`.
 */

type Rect = readonly [x: number, y: number, width: number, height: number];

export const HOUSE_SIGNS = [
  /** On the outfield wall: the skyline from the game's share picture. */
  "verticopolis",
  "gumlark",
  /** Low on a side wall. */
  "gumlarkSide",
  /** An offer to whoever wants the space. */
  "yourAd",
  /**
   * Behind the plate, so in the picture on every pitch and filling it in a slow replay: plain, with
   * letters duller than the ball that passes in front of them.
   */
  "verticopolisPlate",
  "gumlarkPlate",
  "yourAdPlate",
] as const;
export type HouseSign = (typeof HOUSE_SIGNS)[number];

/** Width of each board for its height, as `fences.ts` hangs it. */
export const HOUSE_SHAPE: Record<HouseSign, number> = {
  verticopolis: 8.4 / 1.75,
  gumlark: 8.4 / 1.75,
  gumlarkSide: 5.6 / 0.84,
  yourAd: 8.4 / 1.75,
  verticopolisPlate: 4.6 / 0.86,
  gumlarkPlate: 4.6 / 0.86,
  yourAdPlate: 4.6 / 0.86,
};

// Verticopolis's own "Metropolis Dusk" colors.
const INDIGO = "#1b1b40";
const PLUM = "#37285a";
const CORAL = "#ef6b5e";
const GOLD = "#ffc94a";
const CROWN = "#ffe6a0";
const TOWER = "#140f2e";
const FAR_TOWER = "#241a4a";

// Gumlark's.
const CREAM = "#fff0dc";
const NAVY = "#23395b";
const WING = "#5c7fa8";
const BEAK = "#ffb43a";
const GUM = "#ff5d8f";
const SHINE = "#ffd3e0";

/** The widths and heights of a tower's steps from the ground up, with its columns of windows. */
const STEPS = [
  [1, 0.34, 4],
  [0.72, 0.28, 3],
  [0.46, 0.26, 2],
  [0.16, 0.12, 0],
] as const;

export const tower = (
  g: CanvasRenderingContext2D,
  center: number,
  ground: number,
  width: number,
  height: number,
  color: string,
): void => {
  let top = ground;
  for (const [share, rise, columns] of STEPS) {
    const w = width * share;
    const h = height * rise;
    top -= h;
    g.fillStyle = color;
    // A little overlap, or a hairline of sky shows between the steps.
    g.fillRect(center - w / 2, top, w, h + 0.5);
    if (!columns) continue;
    const rows = 3;
    const [gapX, gapY] = [w * 0.13, h * 0.13];
    const paneW = (w - gapX * (columns + 1)) / columns;
    const paneH = (h - gapY * (rows + 1)) / rows;
    g.fillStyle = GOLD;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        // As in the game's own picture, somebody is always out.
        if ((row + column) % 5 === 0) continue;
        const x = center - w / 2 + gapX + column * (paneW + gapX);
        g.fillRect(x, top + gapY + row * (paneH + gapY), paneW, paneH);
      }
    }
  }
  g.fillStyle = color;
  g.fillRect(center - width * 0.02, top - height * 0.09, width * 0.04, height * 0.1);
  g.fillStyle = CROWN;
  g.beginPath();
  g.arc(center, top - height * 0.1, width * 0.05, 0, Math.PI * 2);
  g.fill();
};

/** The wordmark is set in the system's plain bold face, as the game's own picture has it. */
export const wordmark = (
  g: CanvasRenderingContext2D,
  left: number,
  baseline: number,
  width: number,
  white: string,
  gold: string,
): void => {
  const font = (size: number) => `800 ${size}px 'Liberation Sans', Arial, Helvetica, sans-serif`;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.font = font(100);
  const [first, second] = [g.measureText("VERTICO").width, g.measureText("POLIS").width];
  const mark = 26;
  const scale = width / (first + second + mark * 1.15);
  g.save();
  g.translate(left, baseline);
  g.scale(scale, scale);
  g.fillStyle = white;
  g.fillText("VERTICO", 0, 0);
  g.fillStyle = gold;
  g.fillText("POLIS", first, 0);
  g.font = font(mark);
  g.fillText("\u2122", first + second + 2, -50);
  g.restore();
};

const verticopolis = (g: CanvasRenderingContext2D, w: number, h: number): void => {
  const dusk = g.createLinearGradient(0, 0, 0, h);
  dusk.addColorStop(0, INDIGO);
  dusk.addColorStop(0.55, PLUM);
  dusk.addColorStop(1, CORAL);
  g.fillStyle = dusk;
  g.fillRect(0, 0, w, h);
  const center = h * 0.72;
  g.fillStyle = GOLD;
  g.beginPath();
  g.arc(center, h * 0.48, h * 0.33, 0, Math.PI * 2);
  g.fill();
  tower(g, center - h * 0.42, h, h * 0.34, h * 0.62, FAR_TOWER);
  tower(g, center + h * 0.42, h, h * 0.34, h * 0.58, FAR_TOWER);
  tower(g, center, h, h * 0.5, h * 0.84, TOWER);
  wordmark(g, h * 1.42, h * 0.67, w - h * 1.62, "#ffffff", GOLD);
};

const verticopolisPlate = (g: CanvasRenderingContext2D, w: number, h: number): void => {
  // Neither as dark as a navy helmet nor as light as the ball, which both pass in front of it.
  g.fillStyle = "#4a3a78";
  g.fillRect(0, 0, w, h);
  // An upright phone cuts off the left fifth of the board.
  wordmark(g, w * 0.23, h * 0.65, w * 0.7, "#a297c8", "#c7983a");
};

const LARK_BODY =
  "M4 40L24 50C28 30 42 20 54 22C66 24 70 34 68 46C66 68 52 80 34 78C18 76 10 62 4 40Z";
const LARK_WING = "M22 52C34 48 46 52 50 62C40 70 26 68 22 52Z";
const LARK_BEAK = "M66 33L76 38L67 43Z";
const GUMLARK_WORD =
  "M146.60 83.40Q138.50 83.40 132 79.70Q125.50 76 121.75 68.55Q118 61.10 118 49.80Q118 41.50 120.15 35Q122.30 28.50 126.60 23.95Q130.90 19.40 137.15 17Q143.40 14.60 151.60 14.60Q157.80 14.60 162.85 16Q167.90 17.40 171.60 20Q175.30 22.60 177.35 26.20Q179.40 29.80 179.50 34.30L164.30 39Q164.20 35.30 162.40 32.80Q160.60 30.30 157.60 28.95Q154.60 27.60 150.90 27.60Q145.70 27.60 142.15 29.95Q138.60 32.30 136.75 37.10Q134.90 41.90 134.90 49.10Q134.90 54.50 135.95 58.55Q137 62.60 139.10 65.30Q141.20 68 144.25 69.35Q147.30 70.70 151.50 70.70Q155.70 70.70 158.75 69.40Q161.80 68.10 163.60 65.40Q165.40 62.70 165.50 58.50L153.80 58.50L153.80 47.10L181.50 47.10L181.50 82L170.50 82L170.30 65.50L168.30 65.50Q166.60 71.30 163.90 75.30Q161.20 79.30 157 81.35Q152.80 83.40 146.60 83.40M209.70 83.40Q200.30 83.40 195.55 77.05Q190.80 70.70 190.80 57.70L190.80 29.20L207 29.20L207 55.60Q207 63 209.20 66.65Q211.40 70.30 215.90 70.30Q218.60 70.30 220.55 68.95Q222.50 67.60 223.85 65.15Q225.20 62.70 225.85 59.50Q226.50 56.30 226.50 52.50L226.50 29.20L242.60 29.20L242.60 82L229.80 82L229.50 65.70L227.50 65.70Q226 71.90 223.75 75.85Q221.50 79.80 218.10 81.60Q214.70 83.40 209.70 83.40M270.10 82L254 82L254 29.20L266.70 29.20L266.90 44.70L268.90 44.70Q270.30 39 272.60 35.25Q274.90 31.50 278.20 29.65Q281.50 27.80 285.90 27.80Q290.50 27.80 293.55 29.75Q296.60 31.70 298.40 35.45Q300.20 39.20 300.80 44.70L302.50 44.70Q304.10 38.80 306.70 35.05Q309.30 31.30 312.90 29.55Q316.50 27.80 320.70 27.80Q325.20 27.80 328.55 29.55Q331.90 31.30 334.15 34.75Q336.40 38.20 337.50 43.35Q338.60 48.50 338.60 55.30L338.60 82L322.40 82L322.40 57.30Q322.40 52 321.55 48.50Q320.70 45 318.90 43.25Q317.10 41.50 314.30 41.50Q311.10 41.50 308.85 43.60Q306.60 45.70 305.40 49.45Q304.20 53.20 304.20 57.90L304.20 82L288.40 82L288.40 57.60Q288.40 52.10 287.45 48.60Q286.50 45.10 284.65 43.30Q282.80 41.50 280 41.50Q276.80 41.50 274.60 43.60Q272.40 45.70 271.25 49.45Q270.10 53.20 270.10 57.90L270.10 82M365.10 82L349.30 82L349.30 10L365.10 10L365.10 82M389 83.40Q384.60 83.40 381.20 81.65Q377.80 79.90 375.90 76.55Q374 73.20 374 68.40Q374 63.90 375.75 60.95Q377.50 58 380.85 56.25Q384.20 54.50 388.90 53.35Q393.60 52.20 399.60 51.30Q402.50 50.80 404.45 50.35Q406.40 49.90 407.40 48.90Q408.40 47.90 408.40 46Q408.40 43.50 406.60 41.70Q404.80 39.90 400.80 39.90Q398 39.90 395.75 40.90Q393.50 41.90 391.90 43.80Q390.30 45.70 389.50 48.40L375.30 44.20Q376.60 40 378.95 36.90Q381.30 33.80 384.60 31.75Q387.90 29.70 392.15 28.75Q396.40 27.80 401.20 27.80Q409.20 27.80 414.25 30.35Q419.30 32.90 421.75 38.25Q424.20 43.60 424.20 52L424.20 60.10Q424.20 63.70 424.35 67.35Q424.50 71 424.75 74.65Q425 78.30 425.40 82L411.20 82Q410.80 79.70 410.40 76.45Q410 73.20 409.80 69.80L407.90 69.80Q406.50 73.60 403.85 76.75Q401.20 79.90 397.45 81.65Q393.70 83.40 389 83.40M396.30 72Q398.10 72 399.95 71.35Q401.80 70.70 403.50 69.55Q405.20 68.40 406.60 66.70Q408 65 408.70 63L408.50 56.70Q407.60 57.20 406.50 57.50Q404.20 58.20 401.85 58.60Q399.50 59 397.25 59.45Q395 59.90 393.25 60.60Q391.50 61.30 390.50 62.50Q389.50 63.70 389.50 65.80Q389.50 68.60 391.40 70.30Q393.30 72 396.30 72M451.30 82L435.10 82L435.10 29.20L448.30 29.20L448.60 47.10L450.60 47.10Q451.30 40.10 453.25 35.95Q455.20 31.80 458.85 29.90Q462.50 28 467.90 28Q468.70 28 469.70 28.05Q470.70 28.10 472 28.30L471.40 45.50Q469.80 44.70 467.95 44.45Q466.10 44.20 464.70 44.20Q460.80 44.20 457.95 45.70Q455.10 47.20 453.45 50.30Q451.80 53.40 451.30 58.10L451.30 82M494.50 82L478.70 82L478.70 9.90L494.50 9.90L494.50 49.70Q497.40 47.60 499.95 45.20Q502.50 42.80 504.65 40.20Q506.80 37.60 508.55 34.85Q510.30 32.10 511.60 29.20L530 29.20Q528.70 33.10 526.40 36.95Q524.10 40.80 520.80 44.05Q517.50 47.30 512.95 49.60Q508.40 51.90 502.70 52.70L502.70 54.50Q509.90 53.10 514.55 54.45Q519.20 55.80 522 58.80Q524.80 61.80 526.30 65.80Q527.80 69.80 528.80 73.70L530.90 82L513.40 82L512.40 77Q511.40 72.10 510.05 68.60Q508.70 65.10 506.20 63.15Q503.70 61.20 499 61.20L494.50 61.20";
/** What the logo's drawing covers, in its own units. */
const LOGO: Rect = [4, 14, 527, 79];

export const gumlark =
  (paper: string, left = 0, share = 1) =>
  (g: CanvasRenderingContext2D, w: number, h: number): void => {
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    const [x, y, width, height] = LOGO;
    const scale = Math.min((w * 0.88 * share) / width, (h * 0.72) / height);
    g.save();
    g.translate(w * (left + share / 2), h / 2);
    g.scale(scale, scale);
    g.translate(-x - width / 2, -y - height / 2);
    const fill = (d: string, color: string) => {
      g.fillStyle = color;
      g.fill(new Path2D(d));
    };
    const dot = (cx: number, cy: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    };
    const line = (d: string, color: string, thick: number) => {
      g.strokeStyle = color;
      g.lineWidth = thick;
      g.stroke(new Path2D(d));
    };
    g.lineCap = g.lineJoin = "round";
    fill(LARK_BODY, NAVY);
    fill(LARK_WING, WING);
    fill(LARK_BEAK, BEAK);
    dot(56, 34, 3.6, CREAM);
    dot(85, 38, 13, GUM);
    line("M80 32Q82 29 86 29", SHINE, 3);
    line("M36 78V92M46 77V92", NAVY, 4.5);
    fill(GUMLARK_WORD, NAVY);
    g.restore();
  };

/** Where to ask about the space on "Your ad could be here". */
export const CONTACT = "hello@gumlark.com";

const offer =
  (paper: string, ink: string, accent: string, left = 0) =>
  (g: CanvasRenderingContext2D, w: number, h: number): void => {
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const say = (text: string, y: number, size: number, color: string) => {
      g.fillStyle = color;
      g.font = `800 ${size}px 'Liberation Sans', Arial, Helvetica, sans-serif`;
      g.fillText(text, (w * (1 + left)) / 2, y, w * (1 - left) * 0.9);
    };
    say("YOUR AD COULD BE HERE", h * 0.36, h * 0.34, ink);
    say(CONTACT, h * 0.74, h * 0.3, accent);
  };

const DRAW: Record<HouseSign, (g: CanvasRenderingContext2D, w: number, h: number) => void> = {
  verticopolis,
  verticopolisPlate,
  gumlark: gumlark(CREAM),
  // Burns out to white in the sun otherwise, right behind first base.
  gumlarkSide: gumlark("#d9cbb5"),
  yourAd: offer(NAVY, CREAM, BEAK),
  gumlarkPlate: gumlark("#708cac", 0.2, 0.8),
  yourAdPlate: offer("#8a3d5b", "#c9a3b2", "#d09a40", 0.2),
};

/** Draws a sign into its place on the sheet, squeezed by as much as its board will stretch it. */
export const drawHouseSign = (
  g: CanvasRenderingContext2D,
  sign: HouseSign,
  [x, y, width, height]: Rect,
): void => {
  const shape = HOUSE_SHAPE[sign];
  g.save();
  g.beginPath();
  g.rect(x, y, width, height);
  g.clip();
  g.translate(x, y);
  g.scale(width / (height * shape), 1);
  DRAW[sign](g, height * shape, height);
  g.restore();
};
