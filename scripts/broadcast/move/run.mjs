/**
 * Moves the 3D drawing code, its models and the scripts that build them from the app into
 * `packages/scene3d`. The same files in always give the same files out, so a branch from before the
 * move can run it too: see README.md next to this file.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "../../..");
process.chdir(repo);
const APP = "packages/broadcast/src";
const PACKAGE = "packages/scene3d";
const NAME = "@blipit/scene3d";

/** Folders and files that move, from where to where. */
const FOLDERS = [
  ...["field", "motion", "bigscreen", "renderer"].map((f) => [
    `${APP}/${f}`,
    `${PACKAGE}/src/${f}`,
  ]),
  ...["characters", "ballpark"].map((f) => [
    `public/broadcast/${f}`,
    `${PACKAGE}/public/broadcast/${f}`,
  ]),
  ["scripts/broadcast/characters", `${PACKAGE}/scripts/characters`],
  ["scripts/broadcast/motion/recorded", `${PACKAGE}/scripts/motion/recorded`],
  ...["fans", "photos", "skies"].map((f) => [
    `scripts/broadcast/ballpark/${f}`,
    `${PACKAGE}/scripts/ballpark/${f}`,
  ]),
  ...["types", "sampling", "contact", "ballistics", "poseBlend", "cosmetic"].map((f) => [
    `${APP}/timeline/${f}.ts`,
    `${PACKAGE}/src/timeline/${f}.ts`,
  ]),
];
/** They read the state of a game, so they stay in the app and drive the rest from there. */
const STAYS = new Set([
  `${APP}/renderer/stadium.ts`,
  ...["ActorPool", "BroadcastScene", "LooseBat", "dirt", "rosters", "shirts", "teamLooks"].map(
    (f) => `${APP}/renderer/scene/${f}.ts`,
  ),
]);

/** Changes by hand, each of which has to fit exactly once. */
const EDITS = [
  [
    `${APP}/timeline/types.ts`,
    'import type { PlayEvent } from "@feat/gameplay/context/playEvents";\n',
    "",
  ],
  [`${APP}/timeline/types.ts`, "extends PlayFacts = PlayEvent>", "extends PlayFacts = PlayFacts>"],
  // Python finds its files from its own place in the tree.
  ["scripts/broadcast/characters/people.py", "REST.parents[4]", "REST.parents[2]"],
  ["scripts/broadcast/characters/people.py", 'ROOT / "packages/broadcast/src/', 'ROOT / "src/'],
  ["scripts/broadcast/characters/build.py", "REST.parents[4]", "REST.parents[2]"],
  ["scripts/broadcast/characters/skeleton.py", ".parents[3]", ".parents[2]"],
  ["scripts/broadcast/characters/skeleton.py", 'ROOT / "packages/broadcast/src/', 'ROOT / "src/'],
  [
    "scripts/broadcast/characters/athlete.py",
    '.parents[3] / "packages/broadcast/src/',
    '.parents[2] / "src/',
  ],
  [
    "scripts/broadcast/motion/recorded/bake.py",
    '.parents[4] / "packages/broadcast/src/',
    '.parents[3] / "src/',
  ],
  ["scripts/broadcast/ballpark/skies/build.py", ".parents[4]", ".parents[3]"],
  ["scripts/broadcast/ballpark/fans/build.py", ".parents[4]", ".parents[3]"],
  ["scripts/broadcast/ballpark/photos/build.py", ".parents[4]", ".parents[3]"],
];

const problems = [];
const git = (...args) => execFileSync("git", args, { maxBuffer: 1024 ** 3, encoding: "utf8" });
const tracked = git("ls-files", "-z")
  .split("\0")
  .filter((file) => file && existsSync(file));
const known = new Set(tracked);
/** A file with the changes by hand already in it. */
const read = (file) =>
  EDITS.filter(([where]) => where === file).reduce(
    (text, [, from, to]) => {
      if (text.split(from).length !== 2) problems.push(`${file} does not say "${from}" once.`);
      return text.replace(from, () => to);
    },
    readFileSync(file, "utf8"),
  );
const isCode = (file) => /\.(tsx?|m?js)$/.test(file);
const isTest = (file) => /\.(test|testHelper)\.tsx?$|\/testProbe\.ts$/.test(file);

if (tracked.includes("packages/scene3d/src/motion/index.ts")) {
  console.error("The 3D code has already moved.");
  process.exit(1);
}
if (git("status", "--porcelain")) {
  console.error("Commit your changes first, so that the move is a commit of its own.");
  process.exit(1);
}

/* ------------------------------------------------------------------ what moves */

const newPlace = (file) => {
  if (STAYS.has(file)) return null;
  for (const [from, to] of FOLDERS) {
    if (file === from) return to;
    if (file.startsWith(`${from}/`)) return to + file.slice(from.length);
  }
  return null;
};

/** The file an import means, or null for a library. */
const targetOf = (importer, wanted) => {
  let base = null;
  if (wanted.startsWith("@feat/")) base = `src/features/${wanted.slice(6)}`;
  else if (wanted.startsWith(".")) base = path.posix.join(path.posix.dirname(importer), wanted);
  if (!base) return null;
  const ends = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];
  return ends.map((end) => base + end).find((file) => known.has(file)) ?? null;
};
const IMPORT =
  /(\bfrom\s*|\bimport\s*\(?\s*|\bmock\(\s*|\bimport(?:Actual|Original)(?:<[^>]*>)?\(\s*)"([^"\s]+)"/g;
const importsOf = (file) => [...read(file).matchAll(IMPORT)].map(([, , wanted]) => wanted);

/** Things the package may use besides its own files. */
const LIBRARY = /^(three($|\/)|@blipit\/league$|node:|vitest$|prettier$|fs$|path$)/;
/** What keeps a file from living in the package: the first thing it needs from the app. */
const tiedTo = (file) =>
  importsOf(file).find((wanted) => {
    const target = targetOf(file, wanted);
    return target ? !moves.has(target) : !LIBRARY.test(wanted);
  });

const moves = new Map();
for (const file of tracked) {
  const to = newPlace(file);
  if (to) moves.set(file, to);
}
// Tests of the timeline move along if all that they need does.
for (const file of tracked)
  if (file.startsWith(`${APP}/timeline/`) && isTest(file))
    moves.set(file, `${PACKAGE}/src/${file.slice(APP.length + 1)}`);
// A test that plays games stays in the app, and so does every test that uses it.
for (let more = true; more; ) {
  more = false;
  for (const file of [...moves.keys()].filter((f) => isCode(f) && isTest(f)))
    if (tiedTo(file)) more = moves.delete(file);
}
for (const file of moves.keys())
  if (file.startsWith(APP) && isCode(file) && tiedTo(file))
    problems.push(`${file} would move, but needs ${tiedTo(file)} from the app.`);

/* ------------------------------------------------------------------ what changes in the files */

/** Snapshots go where their tests go. */
for (const file of [...moves.keys()]) {
  const test = /^(.*)\/__snapshots__\/([^/]+)\.snap$/.exec(file);
  if (test && known.has(`${test[1]}/${test[2]}`) && !moves.has(`${test[1]}/${test[2]}`))
    moves.delete(file);
}

const entries = new Set(Object.keys(JSON.parse(read(`${PACKAGE}/package.json`)).exports));
const nameInPackage = (file) => {
  const inside = moves.get(file).slice(`${PACKAGE}/src/`.length);
  const short = inside.replace(/(\/index)?\.tsx?$/, "");
  if (/\/index\.tsx?$/.test(inside) && !entries.has(`./${short}`)) return `${NAME}/${short}/index`;
  return `${NAME}/${short}`;
};
const beside = (importer, file) => {
  const from = path.posix.dirname(moves.get(importer));
  const to = moves.get(file).replace(/(\/index)?\.tsx?$/, "");
  const relative = path.posix.relative(from, to) || ".";
  return relative.startsWith(".") ? relative : `./${relative}`;
};

/** Only the app's own scripts know the whole play, so app files take that type from the app. */
const TYPES = `${APP}/timeline/types.ts`;
const WHOLE_PLAY = "@blipit/broadcast/timeline/playScript";
const splitPlayScript = (file, text) =>
  text.replace(
    /import (type )?\{([^}]*)\} from "([^"]+)";\n/g,
    (line, type = "", names, wanted) => {
      if (targetOf(file, wanted) !== TYPES) return line;
      const all = names
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean);
      const whole = all.filter((name) => /^(type )?PlayScript( as \w+)?$/.test(name));
      if (!whole.length) return line;
      const rest = all.filter((name) => !whole.includes(name));
      return [
        rest.length ? `import ${type}{ ${rest.join(", ")} } from "${wanted}";\n` : "",
        `import ${type}{ ${whole.join(", ")} } from "${WHOLE_PLAY}";\n`,
      ].join("");
    },
  );

const withNewImports = (file, text) =>
  text.replace(IMPORT, (all, before, wanted) => {
    const target = targetOf(file, wanted);
    if (!target || !moves.has(target)) return all;
    return `${before}"${moves.has(file) ? beside(file, target) : nameInPackage(target)}"`;
  });

/** Longest first, so that a file goes before its folder. */
const PLACES = [
  ...[...moves].filter(([file]) => file.startsWith(APP)),
  ...FOLDERS.filter(([from]) => !from.endsWith(".ts")),
].sort(([a], [b]) => b.length - a.length);
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ANY_PLACE = new RegExp(
  `(?<![\\w-])(${PLACES.map(([from]) => escaped(from)).join("|")})(?![\\w-])`,
  "g",
);
const NEW_PLACE = new Map(PLACES);
/** Mentions of a place in text, comments and paths from the root. */
const withNewPlaces = (text) =>
  text.replace(ANY_PLACE, (from, _, at) => {
    const rest = /^[\w./-]*/.exec(text.slice(at + from.length))[0].replace(/[.]$/, "");
    return stayingFile(from + rest) ? from : NEW_PLACE.get(from);
  });
const stayingFile = (file) => known.has(file) && !moves.has(file);

/** Tests in the package run in its folder, so what they open from there is still in the same place. */
const OPENED = /(["'`])((?:\.\.\/)*)(public\/broadcast\/(?:characters|ballpark))/g;
const withNewOpened = (file, text) =>
  text.replace(OPENED, (all, quote, up, place) => {
    if (!up) return moves.has(file) && isCode(file) ? `${quote}\0${place}` : all;
    if (!moves.has(file)) return all;
    const from = path.posix.dirname(moves.get(file));
    return `${quote}${path.posix.relative(from, PACKAGE)}/\0${place}`;
  });

/** Links from one document to another, when either of them moves. */
const withNewLinks = (file, text) =>
  text.replace(/\]\((?![a-z]+:|#)([^)#\s]+)(#[^)\s]*)?\)/g, (all, link, anchor = "") => {
    const old = path.posix.join(path.posix.dirname(file), link).replace(/\/$/, "");
    const place = moves.get(old) ?? (stayingFile(old) ? old : NEW_PLACE.get(old)) ?? old;
    if (!moves.has(file) && place === old) return all;
    const from = path.posix.dirname(moves.get(file) ?? file);
    const relative = path.posix.relative(from, place);
    return `](${relative}${link.endsWith("/") ? "/" : ""}${anchor})`;
  });

const PROSE = /^(docs|\.agents|\.github|scripts|e2e|src|public\/broadcast)\/|^[^/]+\.(md|ts|mjs)$/;
const TEXT = /\.(tsx?|m?js|mdx?|py|ya?ml|html|txt)$/;
const MOVER = "scripts/broadcast/move/";
/** They tell how things were, or say both places on purpose. */
const AS_IT_WAS = /^docs\/broadcast\/dev-log\.md$|^\.github\/workflows\/|^vite\.config\.ts$/;

const changed = new Map();
for (const file of tracked) {
  if (!TEXT.test(file) || file.startsWith(MOVER) || AS_IT_WAS.test(file)) continue;
  if (!moves.has(file) && !PROSE.test(file)) continue;
  const old = readFileSync(file, "utf8");
  let text = read(file);
  if (isCode(file)) {
    if (!moves.has(file) && !file.endsWith("/playScript.ts")) text = splitPlayScript(file, text);
    text = withNewImports(file, text);
  }
  if (/\.md$/.test(file)) text = withNewLinks(file, text);
  if (/\.py$/.test(file) && moves.has(file)) text = text.replace(/\/ "public\/broadcast\//g, '/ "\0public/broadcast/'); // prettier-ignore
  text = withNewPlaces(withNewOpened(file, text).replace(/\0public\/broadcast\//g, "\0"));
  text = text.replaceAll("\0", "public/broadcast/");
  if (text !== old) changed.set(file, text);
}

if (problems.length) {
  console.error(["Nothing was moved.", ...new Set(problems)].join("\n- "));
  process.exit(1);
}

/* ------------------------------------------------------------------ do it */

for (const [file, text] of changed) writeFileSync(file, text);
for (const [from, to] of moves) {
  mkdirSync(path.dirname(to), { recursive: true });
  renameSync(from, to);
}
const now = [...changed.keys()].map((file) => moves.get(file) ?? file);
const run = (tool, args) => execFileSync("yarn", [tool, ...args], { stdio: "inherit" });
const code = now.filter((file) => /^(src|packages|e2e|scripts)\/.*\.tsx?$/.test(file));
if (code.length) run("eslint", ["--fix", ...code]);
const others = now.filter((file) => !code.includes(file) && /\.(tsx?|md|m?js)$/.test(file));
if (others.length) run("prettier", ["--write", "--log-level", "warn", ...others]);
git("add", "-A");
const kept = [...known].filter((f) => f.startsWith(`${APP}/renderer/`) && !moves.has(f));
console.log(`Moved ${moves.size} files and changed ${changed.size}.`);
console.log(
  `Still in the app: ${kept.filter((f) => statSync(f).isFile()).length} files of renderer/.`,
);
