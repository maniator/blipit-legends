import { LARK_BODY, LARK_WING, LETTERS } from "./art";

/**
 * "Big Chew", the Gumlark studio's intro: a lark hops in, blows a bubble until it fills the
 * screen, and the pop leaves the lark and the studio's name.
 *
 * The art is drawn in a space of 1280 by 720 that is fitted into the screen. On other shapes of
 * screen the bubble grows further, so that it still covers all of it.
 */

/** Seconds from the first picture to the last one, which can stay up. */
export const BIG_CHEW_SECONDS = 4.2;

const ART = { width: 1280, height: 720 };
const COLORS = {
  cream: "#fff0dc",
  navy: "#23395b",
  pink: "#ff5d8f",
  wing: "#5c7fa8",
  beak: "#ffb43a",
  shine: "#ffd3e0",
  cheek: "#3a5681",
};
/** What the canvas shows around the lark, so the page behind it can match. */
export const BACKDROP = COLORS.cream;
export const INK = COLORS.navy;

const FULL_CIRCLE = Math.PI * 2;

// ── Timing helpers ──────────────────────────────────────────────────────────
const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** How far `t` has come between two moments, from 0 to 1. */
const progress = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const easeInOut = (k: number) => k * k * (3 - 2 * k);
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeIn = (k: number) => k ** 3;
/** Shoots a little past the end and comes back. */
const overshoot = (k: number) =>
  k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** The same for the same number, so that every showing looks alike. Not for the game. */
const scatter = (n: number) => {
  const wave = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return wave - Math.floor(wave);
};

type Context = CanvasRenderingContext2D;

const circle = (c: Context, x: number, y: number, radius: number, color: string) => {
  if (radius <= 0) return;
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, radius, 0, FULL_CIRCLE);
  c.fill();
};

const drawBubble = (c: Context, x: number, y: number, radius: number) => {
  circle(c, x, y, radius, COLORS.pink);
  const shineAt = radius * 0.68;
  c.strokeStyle = COLORS.shine;
  c.lineWidth = Math.max(1, radius * 0.13);
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y, shineAt, Math.PI * 1.12, Math.PI * 1.42);
  c.stroke();
  const dot = 4.85;
  circle(c, x + Math.cos(dot) * shineAt, y + Math.sin(dot) * shineAt, radius * 0.065, COLORS.shine);
};

interface Lark {
  /** Where the feet stand. */
  x: number;
  y: number;
  size: number;
  eye: "open" | "wide" | "shut";
  /** Leaning, in radians. */
  lean?: number;
  /** Pressed flat by a landing, from 0 up. */
  squash?: number;
  /** Raised wing and trailing legs, from 0 to 1. */
  wing?: number;
  legs?: number;
  /** Air in the cheek, from 0 to 1. */
  cheek?: number;
  /** Gum stuck to the beak after the pop, from 0 to 1. */
  gum?: number;
  bubble?: { radius: number; wobble: number; /** How far it hides the lark. */ over?: number };
}

/** Where a new bubble starts, in the lark's own space. */
const MOUTH = { x: 75, y: 38 };
const FEET = { x: 41, y: 93 };

const drawLark = (c: Context, paths: Paths, lark: Lark) => {
  const { x, y, size, eye, lean = 0, squash = 0, wing = 0, legs = 0, cheek = 0, gum = 0 } = lark;
  c.save();
  c.translate(x, y);
  c.rotate(lean);
  c.scale(size * (1 + squash * 0.6), size * (1 - squash));
  c.translate(-FEET.x, -FEET.y);

  c.strokeStyle = COLORS.navy;
  c.lineWidth = 4.5;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(36, 74);
  c.lineTo(36 - legs * 7, FEET.y);
  c.moveTo(46, 74);
  c.lineTo(46 - legs * 5, FEET.y);
  c.stroke();

  c.fillStyle = COLORS.navy;
  c.fill(paths.body);

  c.save();
  c.translate(24, 54);
  c.rotate(-wing * 1.1);
  c.scale(1, 1 - wing * 0.25);
  c.translate(-24, -54);
  c.fillStyle = COLORS.wing;
  c.fill(paths.wing);
  c.restore();

  if (eye === "shut") {
    c.strokeStyle = COLORS.cream;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(56, 33, 3.6, 0.25, Math.PI - 0.25);
    c.stroke();
  } else {
    circle(c, 56, 34, eye === "wide" ? 6 : 3.6, COLORS.cream);
    if (eye === "wide") circle(c, 57.2, 34, 2.5, COLORS.navy);
  }
  if (cheek > 0) circle(c, 63, 44, 3 + cheek * 3.4, COLORS.cheek);

  c.fillStyle = COLORS.beak;
  c.beginPath();
  c.moveTo(66, 33);
  c.lineTo(77, 38);
  c.lineTo(67, 43);
  c.fill();

  if (gum > 0) {
    const blobs = [
      [71, 36, 7],
      [64, 41, 5.5],
      [69, 44, 5],
      [77, 41, 4],
      [62, 33, 3.6],
    ] as const;
    for (const [blobX, blobY, radius] of blobs) circle(c, blobX, blobY, radius * gum, COLORS.pink);
    if (gum > 0.5) {
      c.fillRect(66.5, 43, 4, 9 * gum);
      circle(c, 68.5, 43 + 9 * gum, 2.4, COLORS.pink);
    }
  }

  const { bubble } = lark;
  if (bubble && bubble.radius > 0) {
    c.translate(MOUTH.x, MOUTH.y);
    c.scale(1 + bubble.wobble, 1 - bubble.wobble);
    drawBubble(c, bubble.radius * (1 - (bubble.over ?? 0)), 0, bubble.radius);
  }
  c.restore();
};

// ── The story ───────────────────────────────────────────────────────────────
const POP = 2;
const HOPS_END = 0.62;
const BLOWING_FROM = 0.85;
/** The bubble's size when it stops growing gently and starts to take over the screen. */
const BIG_BUBBLE = 46;
const BLOWING_STAND = { x: 560, y: 500, size: 3.4 };

/** The lark and the name side by side, as in the studio's logo. */
const NAME = { x: 383, y: 446, size: 0.92 };
const LOGO_LARK = { x: 225.4, y: 446, size: 2.4 };
const LOGO_BUBBLE = 13;

const POPPED_AT = { x: 640, y: 350 };

const blinks = (t: number, ...moments: number[]) =>
  moments.some((moment) => t >= moment && t < moment + 0.12);

interface Paths {
  body: Path2D;
  wing: Path2D;
  letters: Path2D[];
}

/** How much of the art's space the screen shows, measured from the middle. */
interface View {
  halfWidth: number;
  halfHeight: number;
  /** From the middle to a corner. */
  reach: number;
}

const cover = (c: Context, { halfWidth, halfHeight }: View, color: string) => {
  c.fillStyle = color;
  c.fillRect(ART.width / 2 - halfWidth, ART.height / 2 - halfHeight, halfWidth * 2, halfHeight * 2);
};

const drawBlowing = (c: Context, t: number, paths: Paths, view: View) => {
  const hopping = progress(t, 0, HOPS_END);
  const hop = (hopping * 2) % 1;
  const height = hopping < 1 ? Math.sin(hop * Math.PI) * 70 : 0;
  let landing = 0;
  if (hopping >= 1) landing = Math.exp(-(t - HOPS_END) * 14) * 0.22;
  else if (hop < 0.12) landing = 0.16 * (1 - hop / 0.12);
  const crouch = Math.sin(progress(t, 0.68, 0.88) * Math.PI) * 0.07;

  const blowing = progress(t, BLOWING_FROM, POP - 0.05);
  const takingOver = easeIn(progress(blowing, 0.55, 1));
  const largest = Math.max(446, (view.reach * 1.1 + 80) / BLOWING_STAND.size);
  let radius = 0;
  if (blowing > 0.55) radius = mix(BIG_BUBBLE, largest, takingOver);
  else if (blowing > 0) radius = easeOut(blowing / 0.55) * BIG_BUBBLE + Math.sin(t * 26) * 1.1;

  let eye: Lark["eye"] = "open";
  if (blowing > 0.45) eye = "wide";
  else if (blinks(t, 0.72)) eye = "shut";

  drawLark(c, paths, {
    ...BLOWING_STAND,
    x: mix(ART.width / 2 - view.halfWidth - 140, BLOWING_STAND.x, hopping),
    y: BLOWING_STAND.y - height,
    eye,
    squash: landing - crouch,
    lean: -takingOver * 0.12,
    cheek: clamp(blowing * 8) * (1 - 0.4 * blowing),
    wing: hopping < 1 ? Math.abs(Math.sin(hopping * 12)) * 0.8 : takingOver * 0.9,
    legs: height > 5 ? 0.8 : 0,
    bubble: {
      radius,
      wobble: Math.sin(t * 22) * 0.018,
      over: easeInOut(progress(blowing, 0.62, 1)) * 0.92,
    },
  });
  if (blowing >= 1) cover(c, view, COLORS.pink);
};

const drawName = (c: Context, sincePop: number, paths: Paths) => {
  LETTERS.forEach(({ x, center }, i) => {
    const from = 0.38 + i * 0.055;
    const grown = overshoot(progress(sincePop, from, from + 0.42));
    if (grown <= 0) return;
    c.save();
    c.translate(NAME.x + (x + center) * NAME.size, NAME.y + (1 - grown) * 90);
    c.scale(NAME.size, NAME.size * grown);
    c.translate(-center, 0);
    c.fillStyle = COLORS.navy;
    c.fill(paths.letters[i]!);
    c.restore();
  });
};

const drawLogoLark = (c: Context, sincePop: number, paths: Paths) => {
  const jumping = sincePop < 0.5;
  const shaking = sincePop > 0.98 && sincePop < 1.3;
  let eye: Lark["eye"] = "open";
  if (sincePop < 0.75) eye = "wide";
  else if (blinks(sincePop, 0.8, 1.05, 1.95)) eye = "shut";

  drawLark(c, paths, {
    ...LOGO_LARK,
    y: LOGO_LARK.y - (jumping ? Math.sin(clamp(sincePop / 0.5) * Math.PI) * 46 : 0),
    eye,
    squash: jumping ? 0 : Math.exp(-(sincePop - 0.5) * 12) * 0.2 * Math.cos((sincePop - 0.5) * 24),
    lean: shaking ? Math.sin(sincePop * 60) * 0.09 * (1 - progress(sincePop, 0.98, 1.3)) : 0,
    wing: jumping ? 0.9 * (1 - sincePop / 0.5) : 0,
    gum: 1 - easeInOut(progress(sincePop, 1.15, 1.3)),
    cheek: sincePop > 1.35 && sincePop < 1.7 ? 0.7 : 0,
    bubble: {
      radius: LOGO_BUBBLE * overshoot(progress(sincePop, 1.4, 1.85)),
      wobble: Math.sin(sincePop * 20) * 0.05 * (1 - progress(sincePop, 1.4, 2)),
    },
  });
};

/** What is left of the big bubble: a pink screen with a ragged hole that grows. */
const drawTornBubble = (c: Context, sincePop: number, view: View) => {
  const torn = progress(sincePop, 0, 0.26);
  if (torn >= 1) return;
  const { halfWidth, halfHeight, reach } = view;
  const radius = 30 + easeOut(torn) * Math.max(860, (reach + 60) / 0.8);
  c.fillStyle = COLORS.pink;
  c.beginPath();
  c.rect(ART.width / 2 - halfWidth, ART.height / 2 - halfHeight, halfWidth * 2, halfHeight * 2);
  // Going round the other way than the rectangle, the edge leaves a hole.
  const points = 72;
  for (let i = 0; i <= points; i++) {
    const angle = (-i / points) * FULL_CIRCLE;
    const ragged = 1 + 0.13 * Math.sin(angle * 9 + 1) + 0.07 * Math.sin(angle * 17 + 4);
    const x = POPPED_AT.x + Math.cos(angle) * radius * ragged;
    const y = POPPED_AT.y + Math.sin(angle) * radius * ragged;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
};

const drawFlyingGum = (c: Context, sincePop: number) => {
  const seconds = 0.75;
  if (sincePop < 0 || sincePop > seconds) return;
  const pieces = 34;
  for (let i = 0; i < pieces; i++) {
    const angle = (i / pieces) * FULL_CIRCLE + scatter(i + 2) * 0.5;
    const speed = 1500 * (0.55 + scatter(i * 3 + 2));
    const away = 330 * 0.75 + (speed * (1 - Math.exp(-sincePop * 6))) / 2;
    const fallen = 900 * sincePop ** 2;
    const stretch = 1 + 2.2 * Math.exp(-sincePop * 9);
    const radius = (5 + scatter(i * 7 + 2) * 15) * (1 - easeIn(sincePop / seconds));
    c.save();
    c.translate(
      POPPED_AT.x + Math.cos(angle) * away,
      POPPED_AT.y + Math.sin(angle) * away + fallen,
    );
    c.rotate(angle);
    c.scale(stretch, 1 / Math.sqrt(stretch));
    circle(c, 0, 0, radius, i % 5 === 0 ? COLORS.shine : COLORS.pink);
    c.restore();
  }
};

/** Gives back what draws the moment `t`, in seconds, onto the whole canvas. */
export const createBigChew = (c: Context) => {
  const paths: Paths = {
    body: new Path2D(LARK_BODY),
    wing: new Path2D(LARK_WING),
    letters: LETTERS.map(({ d }) => new Path2D(d)),
  };
  return (t: number) => {
    const { width, height } = c.canvas;
    if (width === 0 || height === 0) return;
    const scale = Math.min(width / ART.width, height / ART.height);
    const halfWidth = width / 2 / scale;
    const halfHeight = height / 2 / scale;
    const view: View = { halfWidth, halfHeight, reach: Math.hypot(halfWidth, halfHeight) };
    c.setTransform(
      scale,
      0,
      0,
      scale,
      width / 2 - (ART.width / 2) * scale,
      height / 2 - (ART.height / 2) * scale,
    );
    cover(c, view, COLORS.cream);
    if (t < POP) {
      drawBlowing(c, t, paths, view);
      return;
    }
    const sincePop = t - POP;
    drawName(c, sincePop, paths);
    drawLogoLark(c, sincePop, paths);
    drawTornBubble(c, sincePop, view);
    drawFlyingGum(c, sincePop);
  };
};
