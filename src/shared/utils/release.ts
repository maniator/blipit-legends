/** What /version.json says about the release that an address serves (vite.config.ts). */
export interface Release {
  version: string;
  sha: string;
  /** What is new, for players. */
  notes: string[];
}

/** The release that is running. Trial sites also show the commit, since many share a version. */
export const runningVersion = (hostname = window.location.hostname): string => {
  const { VITE_APP_VERSION: version, VITE_APP_SHA: sha } = import.meta.env;
  const isTrial = hostname === "staging.blipit.net" || hostname.endsWith(".vercel.app");
  return isTrial ? `${version} (${sha})` : version;
};

/**
 * The release that is online now, or null when that can't be told. Null too when it is not newer
 * than the one running: another build of the same version, or an older release put back.
 */
export const newerRelease = async (
  running = import.meta.env.VITE_APP_VERSION,
): Promise<Release | null> => {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    const { version, sha, notes } = (await response.json()) as Partial<Release>;
    if (!version || !sha || !Array.isArray(notes)) return null;
    const isNewer = version.localeCompare(running, "en", { numeric: true }) > 0;
    return isNewer ? { version, sha, notes } : null;
  } catch {
    return null; // Offline, or a server without the file.
  }
};
