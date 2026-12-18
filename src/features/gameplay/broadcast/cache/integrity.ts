import { BROADCAST_ASSET_DIGESTS } from "./assetDigests";
import { matchesDigest } from "./sha256";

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
    return await matchesDigest(await response.clone().arrayBuffer(), expected);
  } catch {
    return false;
  }
}
