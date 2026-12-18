import { CanvasTexture, Color, SRGBColorSpace, Texture } from "three";

import { jerseyDetails } from "./jersey";
import type { CharacterOptions } from "./types";

/** Generated roster names end in a list index, not a surname or jersey number. */
export function jerseyName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (/^\d+$/.test(parts.at(-1) ?? "")) {
    // Omit a synthetic roster index rather than displaying two conflicting numbers.
    return parts.slice(0, -1).join(" ").toUpperCase();
  }
  if (/^(JR\.?|SR\.?|II|III|IV)$/i.test(parts.at(-1) ?? "") && parts.length > 1) {
    return parts.at(-2)?.toUpperCase() ?? "";
  }
  return parts.at(-1)?.toUpperCase() ?? "";
}

export function uniformTexture(source: Texture, options: CharacterOptions): CanvasTexture {
  const canvas = document.createElement("canvas");
  // Enough texels to read the number on the close-up cameras, bounded per actor.
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas texture rendering is unavailable");
  context.drawImage(source.image as CanvasImageSource, 0, 0, 512, 512);
  const c = new Color(options.role === "umpire" ? "#2a3540" : options.color);
  const jersey = "#" + c.getHexString();
  const ink = c.r + c.g + c.b > 1.2 ? "#20252b" : "#f5f5ec";
  context.globalCompositeOperation = "multiply";
  context.fillStyle = jersey;
  context.fillRect(0, 0, 512, 229);
  // Teams have no stored uniform palette. Keep the stable colour on both
  // shirts and use traditional road greys for visiting players.
  const pants =
    options.role === "umpire" ? "#778087" : options.home === false ? "#bfc7cd" : "#f6f3ec";
  context.fillStyle = pants;
  context.fillRect(0, 229, 512, 283);
  context.globalCompositeOperation = "source-over";
  // Retain the source cloth folds, soften the denim pocket stitching.
  context.globalAlpha = 0.4;
  context.fillRect(0, 229, 512, 283);
  context.globalAlpha = 1;
  jerseyDetails(context, ink, pants, options.role === "umpire");
  // UV atlas: left upper island is the front, middle upper island is the back.
  context.fillStyle = ink;
  context.textAlign = "center";
  const number = String(Math.max(0, Math.min(99, Math.trunc(options.number))));
  if (options.role !== "umpire" && !options.anonymous) {
    context.strokeStyle = ink === "#20252b" ? "#e9e6dc" : "#171a24";
    context.lineWidth = 2.8;
    context.font = "900 46px sans-serif";
    context.strokeText(number, 275, 133, 70);
    context.fillText(number, 275, 133, 70);
    context.lineWidth = 1.15;
    context.font = "bold 14px sans-serif";
    const surname = jerseyName(options.name);
    context.strokeText(surname, 275, 67, 86);
    context.fillText(surname, 275, 67, 86);
    context.lineWidth = 1.6;
    context.font = "900 22px sans-serif";
    context.strokeText(number, 65, 112, 36);
    context.fillText(number, 65, 112, 36);
  }
  if (options.role !== "umpire") {
    context.fillStyle = jersey;
    context.globalAlpha = 0.72;
    // Each leg occupies its own wraparound UV island. Trace the
    // outside seam from waistband to cuff on the exported mesh.
    for (let y = 241; y < 502; y += 4) {
      const t = (y - 241) / 261;
      context.fillRect(97 + t * 9, y, 2.4, 4);
      context.fillRect(294 + t * 18, y, 2.4, 4);
    }
    context.globalAlpha = 1;
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}
