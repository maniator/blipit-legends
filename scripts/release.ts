/**
 * Releases, as "Versioning" in CONTRIBUTING.md describes them:
 *
 *   yarn release [1.2.0]     raises the version and turns the notes in .changes/ into the changelog
 *   yarn release:check       checks a branch: its notes, and that only a release edits the version
 *   node scripts/release.ts notes 1.2.0     prints a release's lines
 *
 * Workflows run it with plain Node, before anything is installed, so it imports only from Node.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const LEVELS = ["none", "patch", "minor", "major"] as const;
type Level = (typeof LEVELS)[number];

export interface Note {
  file: string;
  level: Level;
  /** For players, without the bullet. */
  lines: string[];
}

const FOLDER = ".changes";
const CHANGELOG = "CHANGELOG.md";
const VERSION = /^\d+\.\d+\.\d+$/;

/** Reads a note, or throws what is wrong with it. */
export const readNote = (file: string, text: string): Note => {
  const [, head, body] = /^---\r?\n([^]*?)\r?\n---\r?\n?([^]*)$/.exec(text) ?? [];
  const level = LEVELS.find((name) => name === /^level:\s*(\S+)\s*$/m.exec(head ?? "")?.[1]);
  if (!level) throw new Error(`${file}: start it with "level: ${LEVELS.join(", ")}" between ---`);
  const written = body.split(/\r?\n/).filter((line) => line.trim() !== "");
  const wrong = written.find((line) => !/^- \S.*[.!?]$/.test(line));
  if (wrong) throw new Error(`${file}: write each line as "- A sentence.", not "${wrong}"`);
  if (level !== "none" && written.length === 0)
    throw new Error(`${file}: a ${level} change needs a line for players`);
  if (level === "none" && written.length > 0)
    throw new Error(`${file}: "none" means players notice nothing, so it takes no lines`);
  return { file, level, lines: written.map((line) => line.slice(2)) };
};

export const compareVersions = (a: string, b: string): number => {
  const [left, right] = [a, b].map((version) => version.split(".").map(Number));
  const differs = left.findIndex((part, i) => part !== right[i]);
  return differs < 0 ? 0 : left[differs] - right[differs];
};

export const nextVersion = (version: string, notes: Note[]): string => {
  const [major, minor, patch] = version.split(".").map(Number);
  const has = (level: Level) => notes.some((note) => note.level === level);
  if (has("major")) return `${major + 1}.0.0`;
  if (has("minor")) return `${major}.${minor + 1}.0`;
  if (has("patch")) return `${major}.${minor}.${patch + 1}`;
  throw new Error("No waiting note asks for a release");
};

/** The changelog with the new release on top. The biggest changes come first. */
export const addRelease = (changelog: string, version: string, notes: Note[]): string => {
  const lines = [...notes]
    .sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))
    .flatMap((note) => note.lines.map((line) => `- ${line}`));
  const section = `## ${version}\n\n${lines.join("\n")}\n`;
  const newest = changelog.search(/^## /m);
  return newest < 0
    ? `${changelog.trimEnd()}\n\n${section}`
    : `${changelog.slice(0, newest)}${section}\n${changelog.slice(newest)}`;
};

/** The lines of one release, or nothing when the changelog doesn't have it. */
export const releaseLines = (changelog: string, version: string): string => {
  const sections = changelog.split(/^## /m).slice(1);
  const section = sections.find((text) => text.split(/\r?\n/, 1)[0].trim() === version);
  return section?.split(/\r?\n/).slice(1).join("\n").trim() ?? "";
};

/** Whether a file is part of what players get, and not only of its documents or tests. */
export const reachesPlayers = (file: string): boolean => {
  if (/\.(test|spec|manual)\.[jt]sx?$|\/README\.md$|^src\/(test|__tests__)\//.test(file))
    return false;
  if (/^packages\/[^/]+\/(docs|test|tests)\//.test(file)) return false;
  return (
    /^(src|public|packages|help-site)\//.test(file) ||
    ["package.json", "yarn.lock", "vite.config.ts", "vercel.json"].includes(file)
  );
};

export interface Change {
  files: string[];
  addedNotes: string[];
  branch: string;
  versionBefore: string;
  version: string;
}

/** What is wrong with a branch, in words that say how to put it right. */
export const problemsWith = (change: Change, waiting: Note[]): string[] => {
  const { files, addedNotes, branch, versionBefore, version } = change;
  const asksForRelease = waiting.filter(({ level }) => level !== "none").map(({ file }) => file);
  if (branch.startsWith("release/")) {
    const problems = [];
    if (compareVersions(version, versionBefore) <= 0)
      problems.push(`${version} is not newer than ${versionBefore}`);
    if (asksForRelease.length > 0)
      problems.push(
        `these notes came after the release was made, so make it again: ${asksForRelease.join(", ")}`,
      );
    return problems;
  }
  if (version !== versionBefore)
    return ["Only a release changes the version in package.json. Take your edit out."];
  if (addedNotes.length > 0 || !files.some(reachesPlayers)) return [];
  const name = `${FOLDER}/${branch.replaceAll("/", "-")}.md`;
  return [`This changes what players get, so add ${name}. ${FOLDER}/README.md shows how.`];
};

const git = (...args: string[]): string => execFileSync("git", args, { encoding: "utf8" }).trim();
const versionIn = (json: string): string => (JSON.parse(json) as { version: string }).version;

const waitingNotes = (): Note[] =>
  (existsSync(FOLDER) ? readdirSync(FOLDER) : [])
    .filter((file) => file.endsWith(".md") && file !== "README.md")
    .sort()
    .map((file) => readNote(`${FOLDER}/${file}`, readFileSync(`${FOLDER}/${file}`, "utf8")));

const release = (named?: string): void => {
  const notes = waitingNotes();
  const json = readFileSync("package.json", "utf8");
  const before = versionIn(json);
  const asked = nextVersion(before, notes);
  if (named && (!VERSION.test(named) || compareVersions(named, asked) < 0))
    throw new Error(`${named} has to be a version like ${asked}, or a later one`);
  const version = named ?? asked;
  writeFileSync("package.json", json.replace(`"version": "${before}"`, `"version": "${version}"`));
  writeFileSync(CHANGELOG, addRelease(readFileSync(CHANGELOG, "utf8"), version, notes));
  for (const { file } of notes) rmSync(file);
  console.log(`${before} is now ${version}. Read the new lines in ${CHANGELOG}, then commit.`);
};

const check = (base = "origin/master", branch = git("branch", "--show-current")): void => {
  const from = git("merge-base", base, "HEAD");
  const diff = (...args: string[]) =>
    git("diff", "--name-only", "--no-renames", ...args, from, "HEAD")
      .split("\n")
      .filter(Boolean);
  const change: Change = {
    files: diff(),
    addedNotes: diff("--diff-filter=A").filter((file) => file.startsWith(`${FOLDER}/`)),
    branch,
    versionBefore: versionIn(git("show", `${from}:package.json`)),
    version: versionIn(readFileSync("package.json", "utf8")),
  };
  const problems = problemsWith(change, waitingNotes());
  if (problems.length > 0) throw new Error(problems.join("\n"));
  console.log("Nothing is missing for the next release.");
};

const main = ([command, ...args]: string[]): void => {
  if (command === "cut") release(...args);
  else if (command === "check") check(...args);
  else if (command === "notes")
    console.log(releaseLines(readFileSync(CHANGELOG, "utf8"), args[0] ?? ""));
  else throw new Error("Use cut, check or notes");
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
