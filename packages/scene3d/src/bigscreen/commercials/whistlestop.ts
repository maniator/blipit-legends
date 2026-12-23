import { clamp, pop, ramp, smooth } from "../ease";
import { bend, blob, fill, INK, ink, lettering, oval, type Part, polygon, stroke } from "../paint";
import type { Stage } from "../types";
import type { Beats } from "./types";

/** The stand's own colors. Whistlestop is made up, and so is everybody who works there. */
const CREAM = "#fbe9c0";
const RED = "#c9342b";
const DEEP = "#8f1f1c";
const BUN = "#e5a24f";
const CRUST = "#c37d30";
const SAUSAGE = "#b8482c";
const MUSTARD = "#f6c21c";
const NAVY = "#24406e";

/** Where the counter's top edge is, in the shows' units. */
const COUNTER = 330;
const SELLER = 156;
const TRAY = 470;

const stand = ({ g, wide, high }: Stage): void => {
  g.fillStyle = "#f3cf83";
  g.fillRect(0, 0, wide, high);
  g.fillStyle = "#eec270";
  for (let x = 0; x < wide; x += 96) g.fillRect(x, 0, 48, high);
  // Two rows of planks and a shelf behind the seller keep the wall from being bare.
  stroke(g, "#d9a552", 5, bend([0, 262], [wide / 2, 262], [wide, 262]));
};

const counter = ({ g, wide, high }: Stage): void => {
  g.fillStyle = INK;
  g.fillRect(0, COUNTER - 6, wide, high);
  g.fillStyle = CREAM;
  g.fillRect(0, COUNTER, wide, 16);
  g.fillStyle = RED;
  g.fillRect(0, COUNTER + 20, wide, high);
  lettering(g, "WHISTLESTOP HOT DOGS", [wide / 2, (COUNTER + 20 + high) / 2 + 1], {
    size: 58,
    room: wide * 0.94,
    color: CREAM,
    edge: DEEP,
  });
};

/** A squiggle along a sausage lying down, `amount` of it squeezed out so far. */
const squiggle = (g: CanvasRenderingContext2D, color: string, amount: number): void => {
  if (amount <= 0) return;
  g.beginPath();
  for (let i = 0; i <= 60 * amount; i++) {
    const x = -88 + (176 * i) / 60;
    const y = -48 + Math.sin(i * 0.62) * 9;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.lineWidth = 11;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke();
};

const lunch = (
  g: CanvasRenderingContext2D,
  x: number,
  sauce: { mustard: number; ketchup: number },
): void => {
  g.save();
  g.translate(x, COUNTER);
  ink(g, [
    { trace: blob([-112, -34], [-104, -74], [104, -74], [112, -34], [0, -26]), color: CRUST },
    { trace: bend([-112, -46], [0, -52], [112, -46]), color: SAUSAGE, line: 34 },
    { trace: blob([-116, -44], [0, -34], [116, -44], [104, -4], [-104, -4]), color: BUN },
    { trace: polygon([-122, -20], [122, -20], [104, 4], [-104, 4]), color: "#ffffff" },
  ]);
  for (let i = -4; i < 4; i++)
    fill(g, RED, polygon([i * 28 + 4, -17], [i * 28 + 18, -17], [i * 26 + 16, 1], [i * 26 + 3, 1]));
  squiggle(g, MUSTARD, sauce.mustard);
  g.translate(4, 7);
  squiggle(g, "#d3231d", sauce.ketchup);
  g.restore();
};

interface BottleLook {
  x: number;
  y: number;
  tilt: number;
  color: string;
}

const bottle = (g: CanvasRenderingContext2D, { x, y, tilt, color }: BottleLook): void => {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  ink(g, [
    { trace: polygon([-9, -122], [9, -122], [15, -92], [-15, -92]), color: "#ffffff" },
    { trace: blob([-34, -94], [34, -94], [36, 0], [-36, 0]), color },
    { trace: bend([-24, -92], [0, -92], [24, -92]), color: "#ffffff", line: 10 },
  ]);
  stroke(g, "rgba(255,255,255,0.55)", 6, bend([-16, -72], [-20, -46], [-16, -20]));
  g.restore();
};

interface Mood {
  /** Where the eyes go: -1 to 1. */
  look: number;
  /** 0 smiles, 1 disapproves. */
  stern: number;
  /** 1 faces the crowd, -1 has turned their back. */
  turn: number;
  /** How far up from behind the counter. */
  up: number;
}

const seller = (g: CanvasRenderingContext2D, { look, stern, turn, up }: Mood): void => {
  const back = turn < 0;
  g.save();
  g.beginPath();
  g.rect(-200, -200, 1200, COUNTER + 194);
  g.clip();
  g.translate(SELLER, COUNTER + 60 + (1 - up) * 290);
  g.scale(Math.max(0.06, Math.abs(turn)), 1);
  const bun: Part[] = [
    { trace: blob([-86, -180], [-46, -186], [-34, 0], [-78, 0], [-96, -90]), color: BUN },
    { trace: blob([86, -180], [46, -186], [34, 0], [78, 0], [96, -90]), color: BUN },
  ];
  const sausage: Part = {
    trace: blob([-46, -214], [0, -262], [46, -214], [50, 0], [-50, 0]),
    color: SAUSAGE,
  };
  if (back) {
    ink(g, [sausage]);
    ink(g, [
      { trace: blob([-92, -184], [0, -196], [92, -184], [100, -80], [88, 0], [-88, 0], [-100, -80]), color: BUN }, // prettier-ignore
    ]);
    stroke(g, CRUST, 6, bend([-46, -150], [0, -160], [46, -150]));
    // The apron's bow says which side this is.
    ink(
      g,
      [
        { trace: bend([-94, -84], [0, -74], [94, -84]), color: "#ffffff", line: 9 },
        { trace: blob([0, -78], [-40, -104], [-44, -58]), color: "#ffffff" },
        { trace: blob([0, -78], [40, -104], [44, -58]), color: "#ffffff" },
        { trace: oval(0, -78, 9), color: "#ffffff" },
      ],
      4,
    );
  } else {
    ink(g, [sausage, ...bun]);
    fill(g, "rgba(255,255,255,0.28)", oval(-22, -214, 7, 20, 0.35));
    const pupil = look * 8;
    for (const side of [-1, 1]) {
      ink(g, [{ trace: oval(side * 19, -186, 15, 18), color: "#ffffff" }], 4);
      fill(g, INK, oval(side * 19 + pupil, -184 + stern * 2, 7, 8));
      // Lids come down and brows come together.
      if (stern > 0) {
        g.save();
        oval(side * 19, -186, 15, 18)(g);
        g.clip();
        g.fillStyle = "#9c3820";
        g.fillRect(side * 19 - 20, -210, 40, 6 + stern * 16);
        g.restore();
      }
      const inner = -216 + stern * 11;
      stroke(g, INK, 7, bend([side * 34, -214], [side * 20, -220 + stern * 4], [side * 8, inner]));
    }
    stroke(g, INK, 6, bend([-20, -146], [0, -132 - stern * 22], [20, -146]));
  }
  // A conductor's cap, since the trains stop here.
  ink(g, [
    { trace: blob([-58, -236], [-64, -284], [0, -300], [64, -284], [58, -236]), color: NAVY },
    { trace: bend([-52, -240], [0, -234], [52, -240]), color: "#ffffff", line: 16 },
  ]);
  if (!back) {
    ink(g, [{ trace: blob([-54, -232], [0, -238], [54, -232], [36, -218], [-36, -218]), color: INK }], 3); // prettier-ignore
    ink(g, [{ trace: oval(0, -268, 13), color: MUSTARD }], 4);
  }
  g.restore();
};

/** Words beside the seller, a line each. They pop in once and then stand still. */
const words = ({ g, wide }: Stage, lines: string[], since: number, color = "#ffffff"): void =>
  lines.forEach((line, i) =>
    lettering(g, line, [(wide + 290) / 2, (lines.length > 1 ? 50 : 82) + i * 72], {
      size: lines.length > 1 ? 72 : 100,
      room: wide - 320,
      color,
      scale: pop(clamp(0.3 + since * 3)),
    }),
  );

/**
 * "Whistlestop Hot Dogs. Mustard encouraged." "What about ketchup?" "They'll serve you. They won't
 * look at you." And they don't.
 */
export const drawWhistlestop = (stage: Stage, time: number, beats: Beats): void => {
  const { g, wide } = stage;
  const { asks, answers, punch } = beats;
  stand(stage);
  const pour = ramp(time, 1.3, 2.5);
  const arrival = smooth(ramp(time, asks, asks + 0.7));
  const serve = smooth(ramp(time, answers, answers + 0.7));
  const turning = smooth(ramp(time, punch - 0.15, punch + 0.4));
  seller(g, {
    up: pop(clamp(0.2 + time * 1.6)),
    look: arrival > 0 ? 0.4 + arrival * 0.6 : pour > 0 && pour < 1 ? 0.8 : 0,
    stern: smooth(ramp(time, asks + 0.6, asks + 1.1)),
    turn: Math.cos(turning * Math.PI),
  });
  counter(stage);
  lunch(g, TRAY + serve * 30, { mustard: pour, ketchup: ramp(time, answers + 0.5, punch - 0.2) });
  if (time < asks) {
    const tip = ramp(time, 0.9, 1.3) * (1 - ramp(time, 2.5, 2.8));
    // Over the sausage, following its own squiggle.
    const x = TRAY + 150 - tip * 40 - pour * tip * 10;
    const at = -88 + 176 * pour;
    bottle(g, {
      x: tip > 0 ? x + (TRAY + at - x) * tip : TRAY + 175,
      y: COUNTER - tip * 172,
      tilt: tip * Math.PI,
      color: MUSTARD,
    });
  } else {
    const pouring = ramp(time, answers + 0.2, answers + 0.5) * (1 - ramp(time, punch - 0.2, punch));
    const at = TRAY + 30 - 84 + 176 * ramp(time, answers + 0.5, punch - 0.2);
    const home = wide + 60 - arrival * 120;
    bottle(g, {
      x: home + (at - home) * pouring,
      y: COUNTER - pouring * 165,
      tilt: pouring * Math.PI,
      color: "#d3231d",
    });
  }
  if (time < asks) words(stage, ["MUSTARD", "ENCOURAGED"], time - 1.3, MUSTARD);
  else if (time < answers) words(stage, ["KETCHUP?"], time - asks - 0.3);
  else if (time < punch) words(stage, ["WE'LL", "SERVE YOU."], time - answers);
  else words(stage, ["WE WON'T", "LOOK AT YOU."], time - punch, MUSTARD);
};
