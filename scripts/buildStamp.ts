import { execFileSync } from "node:child_process";

import { version } from "../package.json";

const commit = (): string => {
  try {
    const [own, subject] = execFileSync("git", ["log", "-1", "--format=%H%n%s"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).split("\n");
    // A commit on `production` names the one it puts live (put-live.yml).
    return (/^Live: ([\da-f]{7})$/.exec(subject)?.[1] ?? own).slice(0, 7);
  } catch {
    return process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "unknown"; // No history here.
  }
};

/** Which release a build is, for the game, the help pages and /version.json. */
export const buildStamp = { version, sha: commit() };
