/** What /version.json says about the release that an address serves (vite.config.ts). */
export interface Release {
  version: string;
  sha: string;
  /** Recent releases, newest first, with what is new in each for players. */
  releases: { version: string; notes: string[] }[];
}

/** The release that is running. Trial sites also show the commit, since many share a version. */
export const runningVersion = (hostname = window.location.hostname): string => {
  const { VITE_APP_VERSION: version, VITE_APP_SHA: sha } = import.meta.env;
  const isTrial = hostname === "staging.blipit.net" || hostname.endsWith(".vercel.app");
  return isTrial ? `${version} (${sha})` : version;
};

/** How long a notice waits for its news, in milliseconds. */
const PATIENCE = 4000;

/** The release that is online now, or null when that can't be told. */
export const releaseOnline = async (): Promise<Release | null> => {
  try {
    const signal = AbortSignal.timeout(PATIENCE);
    const response = await fetch("/version.json", { cache: "no-store", signal });
    const { version, sha, releases } = (await response.json()) as Partial<Release>;
    if (!version || !sha) return null;
    return { version, sha, releases: Array.isArray(releases) ? releases : [] };
  } catch {
    return null; // Offline, or a server without the file.
  }
};

export interface News {
  /** The new version, or nothing when it has the number that is running. */
  version?: string;
  lines: string[];
  hasMore: boolean;
}

const MOST_LINES = 3;

/** What a release brings to somebody who runs an older one, with the releases they skipped. */
export const newsIn = (
  release: Release | null,
  running: string = import.meta.env.VITE_APP_VERSION,
): News => {
  const isNewer = (version: string) => version.localeCompare(running, "en", { numeric: true }) > 0;
  // An older release that was put back, or another build of the same one, is no news.
  if (!release || !isNewer(release.version)) return { lines: [], hasMore: false };
  const lines = release.releases
    .filter(({ version }) => isNewer(version))
    .flatMap(({ notes }) => notes);
  return {
    version: release.version,
    lines: lines.slice(0, MOST_LINES),
    hasMore: lines.length > MOST_LINES,
  };
};
