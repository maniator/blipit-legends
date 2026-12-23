// @ts-check
// The help at /help: a Starlight site written in Markdown (src/content/docs/).
//
// It builds into public/help/, before the app, so Vite copies it into dist/ and the app's
// service worker saves it for offline use with everything else (`yarn build` runs both).
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";

const fromRepo = (/** @type {string} */ path) =>
  fileURLToPath(new URL(`../${path}`, import.meta.url));

const SITE = "https://blipit.net";
const SHARE_ALT = "BlipIt Baseball Legends: a cap over a baseball-stitched handlebar mustache";

export default defineConfig({
  site: SITE,
  base: "/help",
  outDir: fromRepo("public/help"),
  trailingSlash: "always",
  // Numbers that the game decides, such as how many saves are kept, are imported from its code.
  vite: {
    resolve: { alias: { "@feat": fromRepo("src/features"), "@shared": fromRepo("src/shared") } },
  },
  integrations: [
    starlight({
      // Ends every page title in search results and browser tabs. The header says "How to Play".
      title: "BlipIt Legends Help",
      description: "How to watch, manage and build teams in BlipIt Baseball Legends.",
      // A full address: Starlight would look for a plain path under /help.
      favicon: `${SITE}/images/favicon.svg`,
      // The picture shown when a help page is shared.
      head: [
        ["property", "og:image", `${SITE}/share.png`],
        ["property", "og:image:width", "1200"],
        ["property", "og:image:height", "630"],
        ["property", "og:image:alt", SHARE_ALT],
        ["name", "twitter:image", `${SITE}/share.png`],
        ["name", "twitter:image:alt", SHARE_ALT],
      ].map(([key, name, content]) => ({ tag: "meta", attrs: { [key]: name, content } })),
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
        { label: "Look something up", items: ["stats", "rules", "glossary", "whats-new"] },
        { label: "Keep your games safe", items: ["saves", "troubleshooting"] },
      ],
    }),
  ],
});
