import { publicFiles } from "@blipit/scene3d/publicFiles";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "fs";
import path from "path";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig, type ViteUserConfig } from "vitest/config";

import { offlineList } from "./scripts/broadcast/offlineList";
import { buildStamp } from "./scripts/buildStamp";
import { LongestFirst } from "./scripts/longestFirst";
import { releasesIn } from "./scripts/release";

// Vite puts these into the game's code and into index.html.
process.env.VITE_APP_VERSION = buildStamp.version;
process.env.VITE_APP_SHA = buildStamp.sha;

/** Serves the built help pages in `vite dev`, which otherwise ignores folders in `public/`. */
const helpPagesInDev = (): Plugin => ({
  name: "help-pages-in-dev",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const [pathname] = (req.url ?? "").split("?");
      const page = `${pathname}index.html`;
      if (
        pathname.startsWith("/help/") &&
        pathname.endsWith("/") &&
        existsSync(path.join(server.config.publicDir, page))
      ) {
        req.url = page;
      }
      next();
    });
  },
});

/** How many releases an old copy of the game can read about. The help has them all. */
const RECENT_RELEASES = 10;

/** Says which release an address serves, and what is new in it and the ones before. */
const versionFile = (): Plugin => ({
  name: "version-file",
  apply: "build",
  generateBundle() {
    const changelog = readFileSync(path.resolve(__dirname, "CHANGELOG.md"), "utf8");
    const releases = releasesIn(changelog).slice(0, RECENT_RELEASES);
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: `${JSON.stringify({ ...buildStamp, releases })}\n`,
    });
  },
});

export default defineConfig(({ mode }) => ({
  root: "src",
  publicDir: path.resolve(__dirname, "public"),
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    // PostHog reads these from the live site to show where in the code an error was. The code is
    // public anyway, and only an open developer console downloads them.
    sourcemap: true,
    rollupOptions: {
      output: {
        // Kept in their own folder so the service worker can leave them out of the first install.
        chunkFileNames: ({ moduleIds, facadeModuleId }) => {
          const has = (part: RegExp) =>
            moduleIds.some((id) => part.test(id.split(path.sep).join("/")));
          if (
            has(
              /\/node_modules\/three\/|\/packages\/scene3d\/src\/renderer\/|\/features\/broadcast\/(renderer|components\/BroadcastStage|booth\/(writer|classic))\//,
            )
          )
            return "assets/broadcast/[name]-[hash].js";
          // A name of its own, so a browser test can play without the new engine.
          if (facadeModuleId?.split(path.sep).join("/").includes("/engineAdapter/index."))
            return "assets/engineAdapter-[hash].js";
          if (has(/\/node_modules\/posthog-js\//)) return "assets/recording/[name]-[hash].js";
          return "assets/[name]-[hash].js";
        },
        manualChunks(id) {
          const normalizedId = id.split(path.sep).join("/");
          if (
            normalizedId.includes("/node_modules/react/") ||
            normalizedId.includes("/node_modules/react-dom/") ||
            normalizedId.includes("/node_modules/react-is/")
          ) {
            return "react-vendor";
          }
          if (
            normalizedId.includes("/node_modules/rxdb/") ||
            normalizedId.includes("/node_modules/dexie/") ||
            normalizedId.includes("/node_modules/rxjs/") ||
            normalizedId.includes("/node_modules/mingo/")
          ) {
            return "rxdb-vendor";
          }
          if (normalizedId.includes("/node_modules/styled-components/")) {
            return "styled-vendor";
          }
          if (normalizedId.includes("/node_modules/@dnd-kit/")) {
            return "dnd-vendor";
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      "@storage": path.resolve(__dirname, "src/storage"),
      "@test": path.resolve(__dirname, "src/test"),
      "@feat/broadcast": path.resolve(__dirname, "packages/broadcast/src"),
      "@feat": path.resolve(__dirname, "src/features"),
      "@feat/leagues": path.resolve(__dirname, "src/features/leagues"),
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  define: {
    "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? mode),
    __IS_VERCEL_BUILD__: JSON.stringify(process.env.VERCEL === "1"),
  },
  plugins: [
    react(),
    helpPagesInDev(),
    publicFiles(),
    versionFile(),
    offlineList(path.resolve(__dirname, "dist")),
    VitePWA({
      strategies: "injectManifest",
      srcDir: ".",
      filename: "sw.ts",
      injectRegister: false,
      manifest: false,
      injectManifest: {
        rollupFormat: "es",
        globPatterns: [
          "**/*.{js,css,html,woff2}",
          "images/**",
          "manifest.webmanifest",
          "help/pagefind/**",
        ],
        globIgnores: [
          // 3D Broadcast is large and optional: sw.ts keeps it once someone has opened it.
          "assets/broadcast/**",
          // Only for players who say yes to being recorded, and useless offline.
          "assets/recording/**",
          "**/*.worker-*.js",
          "broadcast/**",
          // Pagefind also writes ready-made search boxes, which the help does not use.
          "help/pagefind/*{ui,highlight}.*",
          "help/pagefind/wasm.unknown.*",
        ],
      },
    }),
  ] as ViteUserConfig["plugins"],
  test: {
    // vmForks creates an isolated V8 VM context per test file, torn down after
    // each file completes. This allows the GC to reclaim RxDB / fake-indexeddb
    // memory between files and prevents heap accumulation across the 145-file
    // suite (the default "forks" pool retains module caches between files in the
    // same worker process, causing 4-6 GB heap growth on CI).
    pool: "vmForks",
    // Start a fresh worker once one holds this much. The default is a third of the machine's
    // memory, which on GitHub is more than Node allows a process, so workers died instead.
    poolOptions: { vmForks: { memoryLimit: "2GB" } },
    // happy-dom is a lightweight DOM implementation that is significantly
    // faster and uses less memory than jsdom. It also makes window.location
    // fully configurable, which prevents the "Cannot redefine property:
    // location" errors that occur in jsdom when using the vmForks pool.
    environment: "happy-dom",
    // There is no server to load the in-game help's frame from.
    environmentOptions: { happyDOM: { settings: { disableIframePageLoading: true } } },
    globals: true,
    // The usual five seconds are too short for a complete game on GitHub's busy machines, where many
    // tests take 15 to 20 seconds and a slow machine twice that.
    testTimeout: 60_000,
    sequence: { sequencer: LongestFirst },
    setupFiles: [
      "@blipit/testing/setup/react-global",
      "@blipit/testing/setup/crypto-subtle",
      "@blipit/testing/setup/setup",
    ],
    coverage: {
      provider: "v8",
      // Patterns are relative to the vitest root, which is "src/" (set by
      // `root: "src"` above).  Do NOT prefix with "src/" — that would look
      // for src/src/** which never exists.
      include: ["**/*.{ts,tsx}"],
      exclude: [
        "index.tsx",
        "sw.ts",
        "test/**",
        "**/*.test.{ts,tsx}",
        "**/*.manual.ts",
        "../e2e/**",
        "../playwright.config.ts",
      ],
      thresholds: {
        lines: 85,
        functions: 90,
        branches: 80,
        statements: 85,
      },
    },
  },
}));
