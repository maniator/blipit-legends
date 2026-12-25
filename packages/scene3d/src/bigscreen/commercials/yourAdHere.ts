import { CONTACT } from "../../renderer/ballpark/houseSigns";
import { pop, ramp, smooth } from "../ease";
import { bend, blob, fill, INK, ink, lettering, oval, stroke } from "../paint";
import type { Canvas, Commercial } from "./types";
import { words } from "./words";

const NAVY = "#24406e";
const CREAM = "#f6ead7";
const GOLD = "#ffd23f";

interface Announcer {
  x: number;
  jacket: string;
  hair: string;
  up: number;
  wave: number;
}

const announcer = ({ g, high }: Canvas, { x, jacket, hair, up, wave }: Announcer): void => {
  if (up <= 0) return;
  g.save();
  g.translate(x, high + 6 + (1 - pop(up)) * 300);
  ink(g, [
    { trace: bend([64, -96], [116, -112], [112, -174 - wave * 12]), color: jacket, line: 28 },
    { trace: oval(112, -192 - wave * 12, 17), color: "#e9b48c" },
    { trace: blob([-88, 10], [-84, -100], [-30, -138], [30, -138], [84, -100], [88, 10]), color: jacket }, // prettier-ignore
    { trace: blob([-22, -134], [22, -134], [0, -66]), color: "#ffffff" },
  ]);
  stroke(g, "#c9342b", 11, bend([0, -118], [2, -100], [0, -82]));
  ink(g, [
    { trace: oval(0, -190, 50, 56), color: "#e9b48c" },
    { trace: blob([-54, -196], [-46, -250], [6, -262], [52, -240], [54, -200], [10, -226]), color: hair }, // prettier-ignore
  ]);
  for (const side of [-1, 1]) fill(g, INK, oval(side * 17, -190, 5, 7));
  stroke(g, INK, 6, bend([-19, -166], [0, -148], [19, -166]));
  // Headsets, since they are still at work.
  stroke(g, INK, 9, bend([-54, -192], [0, -326], [54, -192]));
  ink(g, [
    { trace: oval(-53, -188, 12, 18), color: "#59636f" },
    { trace: oval(53, -188, 12, 18), color: "#59636f" },
    { trace: bend([-52, -174], [-48, -136], [-16, -146]), color: "#59636f", line: 5 },
  ], 3); // prettier-ignore
  g.restore();
};

/** "This spot is for sale." "What's in it now?" "Just us, Jim." */
export const drawYourAdHere: Commercial = (canvas, time, { asks, answers }) => {
  const { g, wide, high } = canvas;
  g.fillStyle = NAVY;
  g.fillRect(0, 0, wide, high);
  g.strokeStyle = CREAM;
  g.lineWidth = 6;
  g.setLineDash([26, 18]);
  g.strokeRect(20, 20, wide - 40, high - 40);
  g.setLineDash([]);
  const [low, small] = [{ at: [wide / 2, 190] as const, room: wide * 0.84, size: 118 }, 92];
  if (time < answers) {
    if (time < asks) words(canvas, ["THIS SPOT", "IS FOR SALE."], time - 0.2, low);
    // Asked what is in it, the space has nothing to show.
    else
      words(canvas, ["IN IT NOW:"], time - asks - 0.1, { ...low, at: [wide / 2, 92], size: small });
  } else {
    const up = (after: number) => smooth(ramp(time, answers + after, answers + after + 0.5));
    const wave = Math.sin((time - answers) * 4);
    announcer(canvas, { x: wide * 0.27, jacket: "#3e6fae", hair: "#d8d8d4", up: up(0.1), wave });
    announcer(canvas, { x: wide * 0.66, jacket: "#7d8b3f", hair: "#5b3a20", up: up(0.45), wave: -wave }); // prettier-ignore
    words(canvas, ["JUST US."], time - answers, { ...low, at: [wide / 2, 82], size: small, color: GOLD }); // prettier-ignore
  }
  const board = { size: 44, room: wide * 0.86, color: GOLD };
  g.fillStyle = NAVY;
  g.fillRect(0, high - 66, wide, 66);
  lettering(g, `YOUR AD HERE: ${CONTACT}`, [wide / 2, high - 32], board);
};
