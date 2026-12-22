// @ts-check
// The help at /help: a Starlight site written in Markdown (src/content/docs/).
//
// It builds into public/help/, before the app, so Vite copies it into dist/ and the app's
// service worker saves it for offline use with everything else (`yarn build` runs both).
import { fileURLToPath } from "node:url";

import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

const fromRepo = (/** @type {string} */ path) =>
  fileURLToPath(new URL(`../${path}`, import.meta.url));

export default defineConfig({
  site: "https://blipit.net",
  base: "/help",
  outDir: fromRepo("public/help"),
  trailingSlash: "always",
  // Numbers that the game decides, such as how many saves are kept, are imported from its code.
  vite: {
    resolve: { alias: { "@feat": fromRepo("src/features"), "@shared": fromRepo("src/shared") } },
  },
  integrations: [
    starlight({
      title: "How to Play",
      description: "How to watch, manage and build teams in BlipIt Baseball Legends.",
      favicon: "/images/blipit-32.png",
      // The app answers unknown addresses under /help itself (HelpFallbackPage).
      disable404Route: true,
      expressiveCode: false,
      // Every topic ends with its own "Read next".
      pagination: false,
      customCss: ["./src/styles/help.css"],
      components: {
        Head: "./src/components/Head.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
        // The game has one dark look, so there is no theme to choose.
        ThemeProvider: "./src/components/Nothing.astro",
        ThemeSelect: "./src/components/Nothing.astro",
      },
      sidebar: [
        { label: "All topics", link: "/" },
        {
          label: "Watch a game",
          items: ["getting-started", "baseball-basics", "game-screen", "3d-broadcast"],
        },
        {
          label: "Take charge",
          items: ["manager-mode", "decision-tuning", "teams", "leagues"],
        },
        { label: "Look something up", items: ["stats", "rules", "glossary"] },
        { label: "Keep your games safe", items: ["saves", "troubleshooting"] },
      ],
    }),
  ],
});
