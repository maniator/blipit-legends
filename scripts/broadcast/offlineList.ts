import { createHash } from "crypto";
import { readdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import type { Plugin } from "vite";

/** Folders of the finished site that 3D Broadcast needs; the studio voices are a separate choice. */
const FOLDERS = [
  "assets/broadcast",
  "broadcast/characters",
  "broadcast/ballpark",
  "broadcast/audio",
];

/** The voices' own threads, which the build puts beside the app's code instead. */
const WORKER = /\.worker-[^/]*\.js$/;

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return filesIn(full);
    // Source maps are for reading error reports, not for playing.
    return entry.name.endsWith(".map") ? [] : [full];
  });

/** Writes `broadcast/offline.json`: every file to keep on a device so 3D runs without a network. */
export const offlineList = (outDir: string): Plugin => ({
  name: "broadcast-offline-list",
  apply: "build",
  closeBundle() {
    const needed = FOLDERS.flatMap((folder) => filesIn(path.join(outDir, folder)));
    const workers = readdirSync(path.join(outDir, "assets")).filter((name) => WORKER.test(name));
    needed.push(...workers.map((name) => path.join(outDir, "assets", name)));
    const files = needed.map((file) => {
      const content = readFileSync(file);
      return {
        path: path.relative(outDir, file).split(path.sep).join("/"),
        bytes: content.byteLength,
        hash: createHash("sha256").update(content).digest("hex").slice(0, 16),
      };
    });
    // Tells a tab still running an older build that these files are not for it.
    const html = readFileSync(path.join(outDir, "index.html"), "utf8");
    const page = /<script type="module"[^>]* src="\/([^"]+)"/.exec(html)?.[1];
    if (!page) throw new Error("index.html has no module script to name in offline.json");
    writeFileSync(path.join(outDir, "broadcast/offline.json"), JSON.stringify({ page, files }));
  },
});
