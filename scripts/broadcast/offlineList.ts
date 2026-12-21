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

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });

/** Writes `broadcast/offline.json`: every file to keep on a device so 3D runs without a network. */
export const offlineList = (outDir: string): Plugin => ({
  name: "broadcast-offline-list",
  apply: "build",
  closeBundle() {
    const files = FOLDERS.flatMap((folder) => filesIn(path.join(outDir, folder))).map((file) => {
      const content = readFileSync(file);
      return {
        path: path.relative(outDir, file).split(path.sep).join("/"),
        bytes: content.byteLength,
        hash: createHash("sha256").update(content).digest("hex").slice(0, 16),
      };
    });
    writeFileSync(path.join(outDir, "broadcast/offline.json"), JSON.stringify({ files }));
  },
});
