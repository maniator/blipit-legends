/**
 * Checks that every link inside the built help leads to a page and section that exist, and that
 * links into the app match a route.
 * Runs after `astro build` as part of `yarn build:help`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { HELP_ADDRESSES } from "../src/features/help/helpAddress.ts";

const root = path.resolve(import.meta.dirname, "../public/help");
const pages = new Map(
  readdirSync(root, { recursive: true })
    .filter((file) => path.basename(file) === "index.html")
    .map((file) => {
      const folder = path.dirname(file).split(path.sep).join("/");
      return [
        folder === "." ? "/help/" : `/help/${folder}/`,
        readFileSync(path.join(root, file), "utf8"),
      ];
    }),
);

const routes = new Set(
  [
    ...readFileSync(path.resolve(import.meta.dirname, "../src/router.tsx"), "utf8").matchAll(
      /\bpath: "([^":*]+)"/g,
    ),
  ].map(([, route]) => `/${route}`),
);
routes.add("/");

const broken = [];
const check = (from, href) => {
  const { origin, pathname, hash } = new URL(href, `https://help.test${from}`);
  if (origin !== "https://help.test") return;
  if (!pathname.startsWith("/help")) {
    if (!routes.has(pathname)) broken.push(`${from} -> ${href}`);
    return;
  }
  const target = pages.get(pathname);
  const id = decodeURIComponent(hash.slice(1));
  if (!target || (id && !target.includes(` id="${id}"`))) broken.push(`${from} -> ${href}`);
};

for (const href of HELP_ADDRESSES) check("/the-app/", href);
for (const [address, html] of pages) {
  for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
    check(address, href);
  }
}

if (pages.size === 0) broken.push("no pages were built");
if (broken.length > 0) {
  console.error(`Broken links in the help:\n${broken.join("\n")}`);
  process.exit(1);
}
console.log(`Help links checked on ${pages.size} pages.`);
