/** Serve the player-model page and open it in a headless browser as `window.models`. */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");

export const openModels = async () => {
  const server = await createServer({
    configFile: false,
    root: here,
    publicDir: path.join(repo, "public"),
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
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.stack));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.models, undefined, { timeout: 60000 });
  await page.evaluate(() => window.models.open());
  return {
    page,
    close: async () => {
      await browser.close();
      await server.close();
    },
  };
};
