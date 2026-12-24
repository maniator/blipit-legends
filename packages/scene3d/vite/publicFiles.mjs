import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";

const HERE = path.resolve(import.meta.dirname, "../public");

const TYPES = { ".webp": "image/webp", ".glb": "model/gltf-binary", ".txt": "text/plain" };

export const publicFile = (...parts) => path.resolve(HERE, ...parts);

/**
 * Serves the package's models and pictures at the addresses the app asks for (`/broadcast/…`), and
 * copies them into a build. Vite has only one public folder, and that one is the app's.
 */
export const publicFiles = (folder = HERE) => ({
  name: "scene3d-public-files",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const { pathname } = new URL(req.url ?? "/", "http://localhost");
      const file = path.join(folder, decodeURIComponent(pathname));
      const inside = file.startsWith(folder + path.sep);
      const found = inside && statSync(file, { throwIfNoEntry: false })?.isFile();
      if (!found) return next();
      res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream");
      createReadStream(file).pipe(res);
    });
  },
  // Before `closeBundle`, when the list of files to keep offline is written.
  writeBundle({ dir }) {
    if (dir && existsSync(folder)) cpSync(folder, dir, { recursive: true });
  },
});
