/**
 * Draws every app icon and the link picture from the SVG files next to this script.
 *
 *   yarn brand:icons
 *
 * An installed app picks up a changed icon only when its address changes. So when the artwork
 * changes, rename the files here and wherever `images/` is named: `public/manifest.webmanifest`,
 * `src/index.html`, `DecisionPanel/constants.ts` and the help site's `Head.astro` and
 * `astro.config.mjs`.
 */
import { chromium } from "@playwright/test";
import { copyFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const publicFile = (name) => fileURLToPath(new URL(`../../public/${name}`, import.meta.url));

const PICTURES = [
  // Android masks this one to its own shape, so the color reaches every edge.
  { from: "app-icon.svg", to: "images/icon-maskable-512.png", width: 512 },
  // iPhones round the corners themselves and paint see-through corners black.
  { from: "app-icon.svg", to: "images/apple-touch-icon.png", width: 180 },
  // Desktop systems show these as they are, so the corners are already round.
  { from: "app-icon.svg", to: "images/icon-512.png", width: 512, corner: 0.22 },
  { from: "app-icon.svg", to: "images/icon-192.png", width: 192, corner: 0.22 },
  { from: "favicon.svg", to: "images/favicon-32.png", width: 32 },
  // Android draws these two in a single color of its own.
  { from: "one-color.svg", to: "images/icon-monochrome-512.png", width: 512, margin: 0.2 },
  { from: "one-color.svg", to: "images/notification-badge.png", width: 96 },
  // Outside images/, which every visitor's device saves for offline use.
  { from: "share.svg", to: "share.png", width: 1200, height: 630 },
];

const browser = await chromium.launch();
for (const { from, to, width, height = width, corner = 0, margin = 0 } of PICTURES) {
  const page = await browser.newPage({ viewport: { width, height } });
  const picture = readFileSync(here(from)).toString("base64");
  const size = `${100 - margin * 200}%`;
  await page.setContent(
    `<style>body { margin: 0; height: 100vh; display: grid; place-items: center; }
     img { width: ${size}; height: ${size}; border-radius: ${corner * 100}%; }</style>
     <img src="data:image/svg+xml;base64,${picture}">`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  await page.screenshot({ path: publicFile(to), omitBackground: true });
  await page.close();
  console.log(`wrote public/${to}`);
}
await browser.close();

for (const name of ["logo.svg", "favicon.svg"]) {
  copyFileSync(here(name), publicFile(`images/${name}`));
  console.log(`wrote public/images/${name}`);
}
