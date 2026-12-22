import type { AreaShape, Art, LineShape, Shape, Stretch } from "./art";
import { isList, roundTo } from "./art";

export const EDGE_WIDTH = 1.6;

interface Pen {
  outline: string;
  /** Outline width in the units of the finished picture. */
  outlineWidth: number;
  /** How much the groups around the art enlarge it. Outlines are divided by it to stay even. */
  scale: number;
}

type Bitten = Extract<Shape, { kind: "bitten" }>;

let lastId = 0;

/** Many logos share a page, so every id is new. */
const nextId = (): string => {
  lastId += 1;
  return `cap-letter-${lastId}`;
};

const stretchTransform = ({ x, y, scaleX, scaleY }: Stretch): string =>
  `translate(${roundTo(x)} ${roundTo(y)}) scale(${roundTo(scaleX, 3)} ${roundTo(scaleY, 3)})`;

const renderArea = ({ path, color, edge, outlined }: AreaShape, pen: Pen): string => {
  const area = `<path d="${path}" fill="${color}"/>`;
  if (!outlined) return area;
  const grown = (paint: string, by: number): string =>
    `<path d="${path}" fill="${paint}" stroke="${paint}" stroke-width="${roundTo((2 * by) / pen.scale)}"/>`;
  if (!edge) return grown(pen.outline, pen.outlineWidth) + area;
  return grown(pen.outline, pen.outlineWidth + EDGE_WIDTH) + grown(edge, EDGE_WIDTH) + area;
};

const renderLine = ({ path, color, width, outlined }: LineShape, pen: Pen): string => {
  const stroke = (paint: string, strokeWidth: number): string =>
    `<path d="${path}" fill="none" stroke="${paint}" stroke-width="${roundTo(strokeWidth)}"/>`;
  const front = stroke(color, width);
  if (!outlined) return front;
  return stroke(pen.outline, width + (2 * pen.outlineWidth) / pen.scale) + front;
};

/** Cuts the bites out, then draws the outline again along their edges. */
const renderBitten = ({ art, bites, path, stretch }: Bitten, pen: Pen): string => {
  const maskId = nextId();
  const clipId = nextId();
  const holes = (grow: number): string =>
    bites
      .map(
        ([x, y, radius]) =>
          `<circle cx="${roundTo(x)}" cy="${roundTo(y)}" r="${roundTo(radius + grow)}"/>`,
      )
      .join("");
  const transform = stretch ? ` transform="${stretchTransform(stretch)}"` : "";
  const mask = `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140"><path fill="#fff" d="M-20 -20H120V120H-20Z"/><g fill="#000">${holes(0)}</g></mask>`;
  const clip = `<clipPath id="${clipId}"><path${transform} d="${path}"/></clipPath>`;
  const biteEdges = `<g clip-path="url(#${clipId})" fill="${pen.outline}">${holes(pen.outlineWidth * 1.05)}</g>`;
  return `${mask}<g mask="url(#${maskId})">${render(art, pen)}${clip}${biteEdges}</g>`;
};

const renderInside = (path: string, art: Art, pen: Pen): string => {
  const id = nextId();
  return `<clipPath id="${id}"><path d="${path}"/></clipPath><g clip-path="url(#${id})">${render(art, pen)}</g>`;
};

const renderShape = (shape: Shape, pen: Pen): string => {
  switch (shape.kind) {
    case "area":
      return renderArea(shape, pen);
    case "line":
      return renderLine(shape, pen);
    case "inside":
      return renderInside(shape.path, shape.art, pen);
    case "bitten":
      return renderBitten(shape, pen);
    case "reach":
      return "";
    case "stretched": {
      const { scaleX, scaleY } = shape.stretch;
      const scale = pen.scale * Math.sqrt(scaleX * scaleY);
      return `<g transform="${stretchTransform(shape.stretch)}">${render(shape.art, { ...pen, scale })}</g>`;
    }
    case "placed": {
      const { x, y, scale = 1, turn = 0, mirrored = false } = shape.spot;
      const transform = [
        `translate(${roundTo(x)} ${roundTo(y)})`,
        turn ? `rotate(${roundTo(turn)})` : "",
        mirrored ? "scale(-1 1)" : "",
        scale === 1 ? "" : `scale(${roundTo(scale)})`,
      ];
      const inner = render(shape.art, { ...pen, scale: pen.scale * scale });
      return `<g transform="${transform.filter(Boolean).join(" ")}">${inner}</g>`;
    }
  }
};

export const render = (art: Art, pen: Pen): string =>
  isList(art) ? art.map((part) => render(part, pen)).join("") : renderShape(art, pen);
