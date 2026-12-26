/** Serve one of the viewer pages next to this folder and open it in a headless browser. */
import { publicFiles } from "@blipit/scene3d/publicFiles";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");

/** `name` is what the page puts on `window` once it is ready to be driven. */
export const openPage = async (root, name) => {
  const server = await createServer({
    configFile: false,
    root,
    publicDir: path.join(repo, "public"),
    plugins: [publicFiles()],
    logLevel: "warn",
    cacheDir: path.join(repo, "node_modules/.vite-motion"),
    resolve: {
      alias: {
        "@storage": path.join(repo, "src/storage"),
        "@feat": path.join(repo, "src/features"),
        "@shared": path.join(repo, "src/shared"),
      },
    },
    server: { port: 0, hmr: false, watch: null, fs: { allow: [repo] } },
  });
  await server.listen();
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: [
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.stack));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction((key) => window[key], name, { timeout: 60000 });
  return {
    page,
    close: async () => {
      await browser.close();
      await server.close();
    },
  };
};

/** The player-model page, with its players loaded, as `window.models`. */
export const openModels = async () => {
  const opened = await openPage(here, "models");
  await opened.page.evaluate(() => window.models.open());
  return opened;
};
