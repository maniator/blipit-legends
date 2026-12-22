/**
 * Brings a branch from before the move of the 3D code into packages/scene3d up to date with master.
 * Files that the branch changed or added move along, with its changes in them. From the repository:
 *
 *   git fetch origin master
 *   git show origin/master:scripts/broadcast/move/bring.mjs > /tmp/bring.mjs
 *   node /tmp/bring.mjs
 *
 * If it stops for a conflict, solve it, run `yarn install`, commit, and run it again: it goes on from
 * there. It commits the move itself without the commit hook, so run the tests afterwards.
 */
import { execFileSync, spawnSync } from "node:child_process";

const target = process.argv[2] ?? "origin/master";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const has = (commit) => spawnSync("git", ["merge-base", "--is-ancestor", commit, "HEAD"]).status === 0; // prettier-ignore
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
const merge = (...args) => {
  const { status } = spawnSync("git", ["merge", "--no-edit", ...args], { stdio: "inherit" });
  if (status !== 0)
    stop("Solve the conflicts above, run `yarn install`, commit, and run this again.");
};

process.chdir(git("rev-parse", "--show-toplevel"));
if (git("status", "--porcelain")) stop("Commit your changes first.");
const TITLE = "refactor(3d): move the 3D drawing code into packages/scene3d";
const move = git(
  "log",
  target,
  "-1",
  "--format=%H",
  "--no-merges",
  `--grep=^${TITLE.replace(/[().]/g, "[$&]")}$`,
);
if (!move) stop(`${target} does not have the move yet.`);

if (!has(move)) {
  // Everything up to the move, while all files are still where the branch knows them.
  if (!has(`${move}^`)) merge(`${move}^`);
  if (!git("ls-files", "packages/scene3d/src/motion/index.ts")) {
    // The move formats what it changes, with the tools of the version it starts from.
    execFileSync("yarn", ["install"], { stdio: "inherit" });
    execFileSync("node", ["scripts/broadcast/move/run.mjs"], { stdio: "inherit" });
    // The commit hook would run the tests of every file that moved, which takes most of an hour.
    git(
      "commit",
      "--no-verify",
      "-m",
      "refactor(3d): move this branch's 3D code into packages/scene3d",
    );
  }
  // The same move was made on both sides, so there is nothing left to combine.
  merge("-s", "ours", move);
}
merge(target);
console.log("Done. Run `yarn install`, `yarn typecheck`, `yarn packages:check` and your tests.");
