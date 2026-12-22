/** Bundle viewer.ts and load it into a headless browser as `window.viewer`. */
import { build } from "esbuild";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));

export const openViewer = async () => {
  const bundle = await build({
    entryPoints: [path.join(here, "viewer.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "viewer",
    tsconfig: path.join(here, "../../../tsconfig.json"),
  });
  const browser = await chromium.launch(
    // A preinstalled browser may differ from the pinned Playwright build.
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  await page.setContent("<body></body>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  return { page, close: () => browser.close() };
};
