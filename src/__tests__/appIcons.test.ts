import { theme } from "@shared/theme";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file));
const manifest = JSON.parse(read("public/manifest.webmanifest").toString()) as {
  theme_color: string;
  icons: { src: string; sizes: string; purpose: string }[];
};
const page = read("src/index.html").toString();

/** Width and height from the start of a PNG file. */
const sizeOf = (file: string) => {
  const png = read(`public/${file}`);
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
};

describe("app icons", () => {
  it.each(manifest.icons)("$src exists and is $sizes", ({ src, sizes }) => {
    expect(sizeOf(src)).toBe(sizes);
  });

  it("has a separate icon for Android to mask", () => {
    const purposes = manifest.icons.map(({ purpose }) => purpose);
    expect(purposes).toEqual(expect.arrayContaining(["any", "maskable", "monochrome"]));
  });

  it("the page links to files that exist", () => {
    const files = [...page.matchAll(/href="\/(images\/[^"]+)"/g)].map(([, file]) => file);
    expect(files).toHaveLength(3);
    for (const file of files) expect(read(`public/${file}`).length).toBeGreaterThan(0);
  });

  it("the link picture is the size the page says", () => {
    const [, width] = page.match(/og:image:width" content="(\d+)"/) ?? [];
    const [, height] = page.match(/og:image:height" content="(\d+)"/) ?? [];
    expect(sizeOf("share.png")).toBe(`${width}x${height}`);
  });

  it("the browser's own bars take the color of the game's panels", () => {
    expect(manifest.theme_color).toBe(theme.colors.bgSurface);
    expect(page).toContain(`<meta name="theme-color" content="${theme.colors.bgSurface}" />`);
  });
});
