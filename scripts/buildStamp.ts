import { execFileSync } from "node:child_process";

import { version } from "../package.json";

/** A commit on `production` names the one it puts live (put-live.yml). */
const nameOf = (sha: string, message: string): string =>
  (/^Live: ([\da-f]{7})\b/.exec(message)?.[1] ?? sha).slice(0, 7);

const commit = (): string => {
  try {
    const [own, subject] = execFileSync("git", ["log", "-1", "--format=%H%n%s"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).split("\n");
    return nameOf(own, subject);
  } catch {
    // No history here. Vercel also tells the commit when its settings allow that.
    const { VERCEL_GIT_COMMIT_SHA: own, VERCEL_GIT_COMMIT_MESSAGE: message = "" } = process.env;
    return own ? nameOf(own, message) : "unknown";
  }
};

/** Which release a build is, for the game, the help pages and /version.json. */
export const buildStamp = { version, sha: commit() };
