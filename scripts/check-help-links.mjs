/**
 * Checks that every link inside the built help leads to a page and section that exist.
 * Runs after `astro build` as part of `yarn build:help`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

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

const broken = [];
for (const [address, html] of pages) {
  for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
    const { origin, pathname, hash } = new URL(href, `https://help.test${address}`);
    if (origin !== "https://help.test" || !pathname.startsWith("/help")) continue;
    const target = pages.get(pathname);
    const id = decodeURIComponent(hash.slice(1));
    if (!target || (id && !target.includes(` id="${id}"`))) broken.push(`${address} -> ${href}`);
  }
}

if (pages.size === 0) broken.push("no pages were built");
if (broken.length > 0) {
  console.error(`Broken links in the help:\n${broken.join("\n")}`);
  process.exit(1);
}
console.log(`Help links checked on ${pages.size} pages.`);
