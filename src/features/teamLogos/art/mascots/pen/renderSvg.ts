import type { LogoVariant } from "../../types";
import { boundsOf, joinBounds, NO_BOUNDS, type Path, type Point } from "./geometry";
import type { Clip, Mark, Pen } from "./Pen";

interface LineWidths {
  /** The dark line around the whole logo. */
  outline: number;
  /** The light line around that, which keeps the logo apart from a dark page. */
  keyline: number;
  /** The ink lines within the logo. */
  ink: number;
}

const LINE_WIDTHS: Record<LogoVariant, LineWidths> = {
  full: { outline: 2.5, keyline: 1.7, ink: 2 },
  small: { outline: 3.6, keyline: 3, ink: 3 },
  cap: { outline: 2.8, keyline: 2.4, ink: 2.6 },
};

const round = (value: number): number => +value.toFixed(2);

const pointText = ({ x, y }: Point): string => `${round(x)} ${round(y)}`;

const pathData = (path: Path): string =>
  path
    .map((segment) => {
      if (segment.type === "close") return "Z";
      if (segment.type === "move") return `M${pointText(segment.to)}`;
      return `C${[segment.control1, segment.control2, segment.to].map(pointText).join(" ")}`;
    })
    .join("");

/** Puts the silhouette in the middle of the 100 by 100 box, as large as its outlines allow. */
const fitToBox = (silhouette: readonly Mark[], margin: number) => {
  const bounds = silhouette.reduce((all, { path, width }) => {
    const { left, top, right, bottom } = boundsOf(path);
    const half = width / 2;
    return joinBounds(all, {
      left: left - half,
      top: top - half,
      right: right + half,
      bottom: bottom + half,
    });
  }, NO_BOUNDS);
  const longest = Math.max(bounds.right - bounds.left, bounds.bottom - bounds.top, 1);
  const scale = (100 - 2 * margin) / longest;
  return {
    scale,
    x: 50 - ((bounds.left + bounds.right) / 2) * scale,
    y: 50 - ((bounds.top + bounds.bottom) / 2) * scale,
  };
};

const clipAttribute = (clip: Clip | null): string => (clip ? ` clip-path="url(#${clip.id})"` : "");

const clipDefinitions = (marks: readonly Mark[]): string => {
  const definitions = new Map<string, string>();
  const define = (clip: Clip | null): void => {
    if (!clip || definitions.has(clip.id)) return;
    define(clip.outer);
    const outer = clipAttribute(clip.outer);
    definitions.set(
      clip.id,
      `<clipPath id="${clip.id}"${outer}><path d="${pathData(clip.path)}"/></clipPath>`,
    );
  };
  for (const { clip } of marks) define(clip);
  return definitions.size > 0 ? `<defs>${[...definitions.values()].join("")}</defs>` : "";
};

/** The silhouette in one color, grown by `margin` on every side. */
const grownSilhouette = (silhouette: readonly Mark[], color: string, margin: number): string => {
  const areas = silhouette.filter(({ width }) => width === 0);
  const tubes = silhouette.filter(({ width }) => width > 0);
  const data = areas.map(({ path }) => pathData(path)).join("");
  const line = `stroke="${color}" stroke-width`;
  return [
    `<path d="${data}" fill="${color}" ${line}="${round(2 * margin)}"/>`,
    ...tubes.map(
      ({ path, width }) =>
        `<path d="${pathData(path)}" fill="none" ${line}="${round(width + 2 * margin)}"/>`,
    ),
  ].join("");
};

const renderMark = ({ path, fill, width, ink, clip }: Mark, inkColor: string, inkWidth: number) => {
  const start = `<path${clipAttribute(clip)} d="${pathData(path)}"`;
  const lineWidth = ink * inkWidth;
  if (width > 0) {
    const edge = `${start} fill="none" stroke="${inkColor}" stroke-width="${round(width + lineWidth)}"/>`;
    const body = `${start} fill="none" stroke="${fill}" stroke-width="${round(width)}"/>`;
    return lineWidth > 0 ? edge + body : body;
  }
  const edge = lineWidth > 0 ? ` stroke="${inkColor}" stroke-width="${round(lineWidth)}"` : "";
  return `${start} fill="${fill}"${edge}/>`;
};

export const renderSvg = ({ marks, colors }: Pen, variant: LogoVariant): string => {
  const { outline, keyline, ink } = LINE_WIDTHS[variant];
  const silhouette = marks.filter((mark) => mark.silhouette);
  const { x, y, scale } = fitToBox(silhouette, outline + keyline + 0.4);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">`,
    `<g transform="translate(${pointText({ x, y })}) scale(${+scale.toFixed(4)})"`,
    ` stroke-linejoin="round" stroke-linecap="round">`,
    clipDefinitions(marks),
    grownSilhouette(silhouette, colors.cream, (outline + keyline) / scale),
    grownSilhouette(silhouette, colors.ink, outline / scale),
    ...marks.map((mark) => renderMark(mark, colors.ink, ink / scale)),
    `</g></svg>`,
  ].join("");
};
