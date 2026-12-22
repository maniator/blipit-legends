import { between, choose, pick, seedOf } from "../renderer/ballpark/variety";
import { mix } from "./colors";
import { fraction, smooth } from "./ease";
import { fill, polygon } from "./paint";
import type { Stage } from "./types";

/** Slowly turning rays behind a card. */
export const sunburst = (
  { g, wide, high }: Stage,
  time: number,
  [dark, light]: readonly [string, string],
): void => {
  g.fillStyle = dark;
  g.fillRect(0, 0, wide, high);
  const reach = wide + high;
  const rays = 12;
  for (let i = 0; i < rays; i++) {
    const from = ((i + time * 0.12) / rays) * Math.PI * 2;
    const to = from + Math.PI / rays;
    const x = wide / 2;
    const y = high * 0.6;
    fill(
      g,
      light,
      polygon(
        [x, y],
        [x + Math.cos(from) * reach, y + Math.sin(from) * reach],
        [x + Math.cos(to) * reach, y + Math.sin(to) * reach],
      ),
    );
  }
};

/** Paper falling for as long as the card is up. */
export const confetti = ({ g, wide, high, frame }: Stage, time: number): void => {
  const seed = seedOf(frame.seed);
  const papers = ["#ffd23f", "#ff4f8b", "#38bdf8", "#ffffff", mix(frame.colors[1], "#ffffff", 0.2)];
  for (let i = 0; i < 54; i++) {
    const fall = time * between(0.22, 0.45, pick(seed, i, 1)) - pick(seed, i, 2) * 0.9;
    if (fall < 0) continue;
    const x = pick(seed, i, 3) * wide + Math.sin(time * 2 + i) * 14;
    const size = between(14, 26, pick(seed, i, 4));
    g.save();
    g.translate(x, fraction(fall) * (high + 40) - 20);
    g.rotate(time * between(-4, 4, pick(seed, i, 5)) + i);
    g.fillStyle = choose(papers, pick(seed, i, 6));
    g.fillRect(
      -size / 2,
      (-size / 2) * 0.6,
      size,
      size * 0.6 * Math.abs(Math.cos(time * 5 + i)) + 2,
    );
    g.restore();
  }
};

/** A slanted banner that sweeps across and hides the cut at its middle. `at` runs from -1 to 1. */
export const wipe = ({ g, wide, high, frame }: Stage, at: number): void => {
  if (at <= -1 || at >= 1) return;
  const eased = Math.sign(at) * smooth(Math.abs(at));
  const slant = high * 0.35;
  const half = wide / 2 + slant;
  const center = wide / 2 + eased * (wide + slant * 3);
  const band = (left: number, right: number, color: string): void =>
    fill(
      g,
      color,
      polygon(
        [center + left + slant, 0],
        [center + right + slant, 0],
        [center + right - slant, high],
        [center + left - slant, high],
      ),
    );
  band(-half - 60, half + 60, "#ffffff");
  band(-half - 30, half + 30, frame.colors[1]);
  band(-half, half, frame.colors[0]);
};
