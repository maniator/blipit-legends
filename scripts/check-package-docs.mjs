/** Checks that every package in packages/ has a README. Runs as part of `yarn lint`. */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../packages");
const missing = readdirSync(root).filter(
  (name) =>
    existsSync(path.join(root, name, "package.json")) &&
    !existsSync(path.join(root, name, "README.md")),
);

if (missing.length > 0) {
  console.error(
    `No README.md in: ${missing.map((name) => `packages/${name}`).join(", ")}\n` +
      "What it should cover: CONTRIBUTING.md, Package docs.",
  );
  process.exit(1);
}
console.log("Every package has a README.");
