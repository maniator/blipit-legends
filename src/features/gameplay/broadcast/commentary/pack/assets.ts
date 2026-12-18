import { matchesDigest } from "../../cache/sha256";

export interface Resource {
  url: string;
  bytes: number;
  sha256: string;
}
interface Options {
  cache: Pick<Cache, "match" | "put">;
  download: boolean;
  progress: (percent: number) => void;
}

/** A worker owns this stream. Terminating it cancels all outstanding fetches.
 * Don't trust a server-supplied Content-Length (or a compressed response). */
async function checkedBytes(
  response: Response,
  { file, report }: { file: Resource; report: (position: number) => void },
) {
  if (
    response.status !== 200 ||
    !response.body ||
    response.headers.get("content-type")?.includes("text/html")
  )
    throw new Error("Missing speech asset");
  const reader = response.body.getReader();
  const data = new Uint8Array(file.bytes);
  let offset = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (offset + value.length > data.length) {
      void reader.cancel();
      throw new Error("Oversized speech asset");
    }
    data.set(value, offset);
    offset += value.length;
    report(offset);
  }
  if (offset !== file.bytes || !(await matchesDigest(data.buffer, file.sha256)))
    throw new Error("Invalid speech asset");
  return data;
}

/** Recheck each file on every open. Missing, damaged and evicted files require
 * an explicit download even when a previous install succeeded. */
export async function readPack<K extends string>(
  files: Record<K, Resource>,
  { cache, download, progress }: Options,
) {
  const keys = Object.keys(files) as K[];
  const total = keys.reduce((size, key) => size + files[key].bytes, 0);
  const result = {} as Record<K, ArrayBuffer>;
  let loaded = 0;
  let last = -1;
  const report = (position: number) => {
    const percent = Math.floor((100 * (loaded + position)) / total);
    if (percent > last) progress((last = percent));
  };
  for (const key of keys) {
    const file = files[key];
    const cached = await cache.match(file.url);
    let data: Uint8Array<ArrayBuffer> | undefined;
    if (cached) {
      try {
        data = await checkedBytes(cached, { file, report });
      } catch {
        // A manual install may repair this one file. No automatic refetch.
      }
    }
    if (!data) {
      if (!download) throw new Error("Incomplete voice pack");
      const response = await fetch(file.url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      data = await checkedBytes(response, { file, report });
      await cache.put(file.url, new Response(data));
    }
    result[key] = data.buffer;
    loaded += file.bytes;
  }
  return result;
}
