/**
 * Releases, as "Versioning" in CONTRIBUTING.md describes them:
 *
 *   yarn release [1.2.0]     raises the version and turns the notes in .changes/ into the changelog
 *   yarn release:check       checks a branch: its notes, and that only a release edits the version
 *   node scripts/release.ts notes 1.2.0     prints a release's lines
 *   node scripts/release.ts decide [<commit before a push>]     says whether this commit goes live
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

/** Every release in the changelog, newest first, with its lines without their bullets. */
export const releasesIn = (changelog: string): { version: string; notes: string[] }[] =>
  [...changelog.matchAll(/^## (\S+)\s*$/gm)].map(([, version]) => ({
    version,
    notes: releaseLines(changelog, version)
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.replace(/^- /, "")),
  }));

/** The changelog without one release, for a release that is made again. */
export const withoutRelease = (changelog: string, version: string): string =>
  changelog
    .split(/^(?=## )/m)
    .filter((section) => section.split(/\r?\n/, 1)[0].trim() !== `## ${version}`)
    .join("");

/** Whether a file is part of what players get, and not only of its documents or tests. */
export const reachesPlayers = (file: string): boolean => {
  if (/\.(test|spec|manual)\.[jt]sx?$|\/README\.md$|^src\/(test|__tests__)\//.test(file))
    return false;
  if (/^packages\/[^/]+\/(docs|test|tests)\//.test(file)) return false;
  return (
    /^(src|public|packages|help-site|scripts\/broadcast\/voices)\//.test(file) ||
    ["package.json", "yarn.lock", "vite.config.ts", "vercel.json"].includes(file)
  );
};

export interface Change {
  files: string[];
  addedNotes: string[];
  branch: string;
  versionBefore: string;
  version: string;
  changelog: string;
}

const askingForRelease = (notes: Note[]): string[] =>
  notes.filter(({ level }) => level !== "none").map(({ file }) => file);

/**
 * What is wrong with a branch, in words that say how to put it right. `own` are the notes that
 * wait on the branch, `waiting` those that wait once it is merged.
 */
export const problemsWith = (change: Change, own: Note[], waiting = own): string[] => {
  const { files, addedNotes, branch, versionBefore, version, changelog } = change;
  if (branch.startsWith("release/")) {
    const problems = [];
    if (compareVersions(version, versionBefore) <= 0)
      problems.push(`${version} is not newer than ${versionBefore}`);
    if (!releaseLines(changelog, version))
      problems.push(`${CHANGELOG} has no lines for ${version}. Run yarn release.`);
    const late = askingForRelease(own);
    if (late.length > 0)
      problems.push(`These notes aren't in the release, so run yarn release again: ${late.join()}`);
    // A fix that was released from its own branch can have left its note on master.
    const told = waiting.filter(
      ({ file, lines }) =>
        !late.includes(file) && lines.some((line) => changelog.includes(`- ${line}\n`)),
    );
    if (told.length > 0)
      problems.push(
        `${CHANGELOG} has these already, so delete them: ${told.map((n) => n.file).join()}`,
      );
    return problems;
  }
  if (version !== versionBefore)
    return ["Only a release changes the version in package.json. Take your edit out."];
  if (addedNotes.length > 0 || !files.some(reachesPlayers)) return [];
  const name = `${FOLDER}/${branch.replaceAll("/", "-")}.md`;
  return [`This changes what players get, so add ${name}. ${FOLDER}/README.md shows how.`];
};

export interface Moment {
  /** False when somebody runs the workflow by hand, on a release/ branch. */
  isPush: boolean;
  version: string;
  versionBefore?: string;
  /** Every version with a tag. */
  released: string[];
  /** Where the tag of this version is, if it has one. */
  taggedAt?: "this commit" | "before the push" | "another commit";
  changelog: string;
  waiting: Note[];
}

const newestOf = (versions: string[]): string | undefined =>
  [...versions].sort(compareVersions).at(-1);

/** Whether a commit goes live, with the reason when it doesn't. Throws when it should but can't. */
export const decide = (moment: Moment): { isRelease: boolean; reason: string } => {
  const { isPush, version, versionBefore, released, taggedAt, changelog, waiting } = moment;
  const stays = (reason: string) => ({ isRelease: false, reason });
  const goes = { isRelease: true, reason: `${version} goes live.` };
  const newest = newestOf(released);
  const hasLines = releaseLines(changelog, version) !== "";

  if (taggedAt === "this commit") {
    if (version === newest) return goes;
    throw new Error(`${newest} is out since. To go back to ${version}, run this with its tag.`);
  }
  if (taggedAt) {
    if (!isPush) throw new Error(`${version} is out already. Run yarn release on this branch.`);
    if (version === versionBefore) return stays("Not a release.");
    if (taggedAt === "before the push")
      throw new Error(`${version} was released before, and a number is never used again.`);
    return stays(`${version} is out already: its branch has now been merged.`);
  }
  if (isPush && version === versionBefore && !hasLines) return stays("Not a release.");
  if (!hasLines) throw new Error(`${CHANGELOG} has no lines for ${version}. Run yarn release.`);
  if (newest && compareVersions(version, newest) < 0)
    throw new Error(`${newest} is out, so ${version} can't be released. Take a later number.`);
  if (isPush && newest && !releaseLines(changelog, newest))
    throw new Error(`${newest} is out, but ${CHANGELOG} here lacks it. Merge its branch first.`);
  const late = askingForRelease(waiting);
  if (late.length > 0)
    throw new Error(
      `These notes aren't in ${version}: ${late.join()}. Run yarn release again, or, to release ` +
        `a single fix, run this workflow on its release/ branch.`,
    );
  return goes;
};

const git = (...args: string[]): string => execFileSync("git", args, { encoding: "utf8" }).trim();
const versionIn = (json: string): string => (JSON.parse(json) as { version: string }).version;

const waitingNotes = (): Note[] =>
  (existsSync(FOLDER) ? readdirSync(FOLDER) : [])
    .filter((file) => file.endsWith(".md") && file !== "README.md")
    .sort()
    .map((file) => readNote(`${FOLDER}/${file}`, readFileSync(`${FOLDER}/${file}`, "utf8")));

const releasedVersions = (): string[] =>
  git("tag", "--list", "v*")
    .split("\n")
    .map((tag) => tag.slice(1))
    .filter((version) => VERSION.test(version));

const release = (named?: string): void => {
  git("fetch", "--quiet", "--tags", "origin");
  const released = releasedVersions();
  const notes = waitingNotes();
  const json = readFileSync("package.json", "utf8");
  const before = versionIn(json);
  let changelog = readFileSync(CHANGELOG, "utf8");
  const newest = newestOf(released);
  let asked = nextVersion(newestOf([before, ...released])!, notes);
  // Not out yet: the release is being made again, with the notes that came since.
  const lines = released.includes(before) ? "" : releaseLines(changelog, before);
  if (lines) {
    asked = newestOf([before, ...(newest ? [nextVersion(newest, notes)] : [])])!;
    changelog = withoutRelease(changelog, before);
    const made = lines.split(/\r?\n/).map((line) => line.replace(/^- /, ""));
    notes.unshift({ file: "", level: "major", lines: made });
  }
  if (named && (!VERSION.test(named) || compareVersions(named, asked) < 0))
    throw new Error(`${named} has to be a version like ${asked}, or a later one`);
  const version = named ?? asked;
  writeFileSync("package.json", json.replace(`"version": "${before}"`, `"version": "${version}"`));
  writeFileSync(CHANGELOG, addRelease(changelog, version, notes));
  for (const { file } of notes) if (file) rmSync(file);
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
    changelog: readFileSync(CHANGELOG, "utf8"),
  };
  const waiting = waitingNotes();
  // On GitHub, HEAD is the branch merged with master, whose notes the release may leave out.
  const tip = git("rev-list", "--parents", "-1", "HEAD").split(" ")[2];
  const onBranch = tip && git("ls-tree", "--name-only", tip, `${FOLDER}/`).split("\n");
  const own = onBranch ? waiting.filter(({ file }) => onBranch.includes(file)) : waiting;
  const problems = problemsWith(change, own, waiting);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  console.log("Nothing is missing for the next release.");
};

const isIn = (commit: string, history: string): boolean => {
  try {
    git("merge-base", "--is-ancestor", commit, history);
    return true;
  } catch {
    return false;
  }
};

const decideHere = (before?: string): void => {
  const version = versionIn(readFileSync("package.json", "utf8"));
  const released = releasedVersions();
  const whereTagged = (): Moment["taggedAt"] => {
    const tagged = git("rev-parse", `v${version}^{commit}`);
    if (tagged === git("rev-parse", "HEAD")) return "this commit";
    return before && isIn(tagged, before) ? "before the push" : "another commit";
  };
  const { isRelease, reason } = decide({
    isPush: Boolean(before),
    version,
    versionBefore: before && versionIn(git("show", `${before}:package.json`)),
    released,
    taggedAt: released.includes(version) ? whereTagged() : undefined,
    changelog: readFileSync(CHANGELOG, "utf8"),
    waiting: waitingNotes(),
  });
  console.error(reason);
  console.log(`version=${version}\nrelease=${isRelease}`);
};

const main = ([command, ...args]: string[]): void => {
  if (command === "cut") release(...args);
  else if (command === "check") check(...args);
  else if (command === "notes")
    console.log(releaseLines(readFileSync(CHANGELOG, "utf8"), args[0] ?? ""));
  else if (command === "decide") decideHere(...args);
  else throw new Error("Use cut, check, notes or decide");
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
