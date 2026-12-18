/** Compare exact bytes before trusting cached media or model data. */
export async function matchesDigest(data: ArrayBuffer, expected: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("") === expected;
}
