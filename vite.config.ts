import react from "@vitejs/plugin-react";
import path from "path";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig, type ViteUserConfig } from "vitest/config";

import {
  isViewerChunk,
  isViewerManifest,
  VIEWER_META,
} from "./src/features/gameplay/broadcast/cache/viewerChunks";

// The shell needs the current optional hashes offline, without fetching or
// precaching the corresponding modules until the player selects Broadcast.
const viewerManifest: Plugin = {
  name: "broadcast-viewer-manifest",
  apply: "build",
  transformIndexHtml(_html, { bundle }) {
    const paths = Object.keys(bundle ?? {})
      .map((file) => "/" + file)
      .filter(isViewerChunk)
      .sort();
    if (!isViewerManifest(paths)) throw new Error("Missing optional broadcast viewer chunks");
    return [
      { tag: "meta", attrs: { name: VIEWER_META, content: paths.join(" ") }, injectTo: "head" },
    ];
  },
};

export default defineConfig(({ mode }) => ({
  root: "src",
  worker: { format: "es" },
  publicDir: path.resolve(__dirname, "public"),
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.split(path.sep).join("/");
          // Keep optional broadcast code out of the core and Workbox precache.
          if (normalizedId.includes("/node_modules/three/")) return "broadcast-three";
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
    viewerManifest,
    VitePWA({
      strategies: "injectManifest",
      srcDir: ".",
      filename: "sw.ts",
      injectRegister: false,
      manifest: false,
      injectManifest: {
        rollupFormat: "es",
        globPatterns: ["**/*.{js,css,html,woff2}", "images/**", "manifest.webmanifest"],
        globIgnores: [
          "**/broadcast/**",
          "assets/broadcast-*.js",
          "assets/BroadcastCanvas-*.js",
          "assets/voiceWorker-*.js",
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
    // happy-dom is a lightweight DOM implementation that is significantly
    // faster and uses less memory than jsdom. It also makes window.location
    // fully configurable, which prevents the "Cannot redefine property:
    // location" errors that occur in jsdom when using the vmForks pool.
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./test/react-global.ts", "./test/crypto-subtle.ts", "./test/setup.ts"],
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
