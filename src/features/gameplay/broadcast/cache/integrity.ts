import { BROADCAST_ASSET_DIGESTS } from "./assetDigests";

/** Reject corrupted or unexpected assets before CacheFirst can pin them offline. */
export async function isVerifiedBroadcastAsset(
  requestUrl: string,
  response: Response,
): Promise<boolean> {
  if (response.status !== 200 || response.headers.get("content-type")?.includes("text/html"))
    return false;
  const expected = BROADCAST_ASSET_DIGESTS[new URL(requestUrl).pathname];
  if (!expected || !globalThis.crypto?.subtle) return false;
  try {
    const hash = new Uint8Array(
      await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer()),
    );
    return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("") === expected;
  } catch {
    return false;
  }
}
