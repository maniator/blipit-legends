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

/** The release that is online now, or null when that can't be told. */
export const newestRelease = async (): Promise<Release | null> => {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    const { version, sha, notes } = (await response.json()) as Partial<Release>;
    return version && sha && Array.isArray(notes) ? { version, sha, notes } : null;
  } catch {
    return null; // Offline, or a server without the file.
  }
};
