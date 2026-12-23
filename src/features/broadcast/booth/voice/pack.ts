import { VOICES_INDEX, VOICES_PREFIX } from "@feat/broadcast/offline/cacheNames";

import { keepInCache, NoSpaceError, removeCache } from "@storage/deviceSpace";

import { forgetSlowDevice } from "./slowDevice";

/**
 * The optional professional-voice download. Everything is served from this site, checked against
 * the manifest and kept in Cache Storage, so after one download the booth works offline.
 */
export interface PackFile {
  name: string;
  bytes: number;
  sha256: string;
}
export interface PackManifest {
  version: string;
  files: PackFile[];
}

export type PackState =
  /** This build does not include the pack, or the browser cannot run it. */
  | { status: "unavailable" }
  | { status: "available"; bytes: number }
  | { status: "downloading"; loaded: number; bytes: number }
  | { status: "ready"; bytes: number }
  | { status: "failed"; message: string; bytes: number; noSpace?: boolean };

export interface VoicePack {
  getState(): PackState;
  subscribe(listener: (state: PackState) => void): () => void;
  /** Look for the pack on this site and in the cache. Never throws. */
  check(): Promise<PackState>;
  /** Fetch whatever is missing. Safe to call again after a failure; finished files are kept. */
  download(signal?: AbortSignal): Promise<PackState>;
  remove(): Promise<void>;
  /** Contents of one file, from the cache only. */
  read(name: string): Promise<Blob>;
  files(): string[];
}

const isManifest = (value: unknown): value is PackManifest => {
  const m = value as PackManifest | null;
  return typeof m?.version === "string" && Array.isArray(m.files) && m.files.length > 0;
};

const hex = (buffer: ArrayBuffer): string =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

const readWithProgress = async (
  response: Response,
  onBytes: (count: number) => void,
): Promise<Blob> => {
  if (!response.body) return response.blob();
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(chunks);
    chunks.push(value as BlobPart);
    onBytes(value.byteLength);
  }
};

export const canRunNeuralVoices = (): boolean =>
  typeof Worker !== "undefined" &&
  typeof WebAssembly !== "undefined" &&
  typeof caches !== "undefined" &&
  typeof crypto?.subtle?.digest === "function";

/** `needs` names the files this build cannot do without, which an older pack may lack. */
export const createVoicePack = (
  baseUrl = "/broadcast/voices/",
  needs: readonly string[] = [],
): VoicePack => {
  let state: PackState = { status: "unavailable" };
  let manifest: PackManifest | null = null;
  let running: Promise<PackState> | null = null;
  const listeners = new Set<(state: PackState) => void>();
  const set = (next: PackState): PackState => {
    state = next;
    listeners.forEach((listener) => listener(next));
    return next;
  };
  const total = () => manifest?.files.reduce((sum, f) => sum + f.bytes, 0) ?? 0;
  const open = () => caches.open(`${VOICES_PREFIX}${manifest?.version}`);
  const keyOf = (name: string) => `${baseUrl}${name}`;

  const loadManifest = async (): Promise<PackManifest | null> => {
    const url = keyOf("manifest.json");
    const index = await caches.open(VOICES_INDEX);
    try {
      const response = await fetch(url, { cache: "no-cache" });
      // Unknown paths fall back to the app's HTML, so a status of 200 proves nothing.
      const parsed: unknown = await response.clone().json();
      if (response.ok && isManifest(parsed)) {
        await index.put(url, response);
        return parsed;
      }
    } catch {
      // Offline, or not part of this build. The cached copy decides.
    }
    const saved: unknown = await (await index.match(url))?.json();
    if (!isManifest(saved)) return null;
    // Offline with an older version's list: it would call itself complete without what we need.
    const names = new Set(saved.files.map(({ name }) => name));
    return needs.every((name) => names.has(name)) ? saved : null;
  };

  /** A new version often changes one small file. Whatever stayed the same moves over. */
  const adoptUnchanged = async (from: Cache, into: Cache, files: PackFile[]): Promise<void> => {
    for (const { name, bytes, sha256 } of files) {
      if (await into.match(keyOf(name))) continue;
      const blob = await (await from.match(keyOf(name)))?.blob();
      if (blob?.size !== bytes) continue;
      const digest = hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
      if (digest !== sha256) continue;
      // The blob is in hand, and storage may not have room for two of it.
      await from.delete(keyOf(name));
      // With no room even so, this one is downloaded again, and the others still get their turn.
      await into.put(keyOf(name), new Response(blob)).catch(() => undefined);
    }
  };

  const fetchMissing = async (signal?: AbortSignal): Promise<PackState> => {
    if (!manifest) await api.check();
    if (!manifest) return state;
    const bytes = total();
    let loaded = 0;
    const cache = await open();
    try {
      for (const file of manifest.files) {
        if (await cache.match(keyOf(file.name))) {
          loaded += file.bytes;
          continue;
        }
        const start = loaded;
        set({ status: "downloading", loaded, bytes });
        const response = await fetch(keyOf(file.name), { signal });
        if (!response.ok) throw new Error(`Could not download ${file.name}`);
        const blob = await readWithProgress(response, (count) => {
          loaded += count;
          set({ status: "downloading", loaded: Math.min(loaded, bytes), bytes });
        });
        const digest = hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
        if (digest !== file.sha256) throw new Error(`${file.name} arrived damaged`);
        const headers = { "content-length": String(file.bytes) };
        await keepInCache(cache, keyOf(file.name), new Response(blob, { headers }), "voices");
        loaded = start + file.bytes;
      }
      return set({ status: "ready", bytes });
    } catch (error) {
      if (signal?.aborted) return set({ status: "available", bytes });
      const noSpace = error instanceof NoSpaceError;
      return set({ status: "failed", message: (error as Error).message, bytes, noSpace });
    }
  };

  const api: VoicePack = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async check() {
      if (!canRunNeuralVoices()) return set({ status: "unavailable" });
      try {
        manifest = await loadManifest();
        if (!manifest) return set({ status: "unavailable" });
        const cache = await open();
        // Only one version is ever kept.
        const current = [`${VOICES_PREFIX}${manifest.version}`, VOICES_INDEX];
        for (const name of await caches.keys()) {
          if (!name.startsWith(VOICES_PREFIX) || current.includes(name)) continue;
          try {
            await adoptUnchanged(await caches.open(name), cache, manifest.files);
          } catch {
            // Unreadable. What did not move over is downloaded again.
          }
          await caches.delete(name);
        }
        const present = await Promise.all(manifest.files.map((f) => cache.match(keyOf(f.name))));
        const missing = manifest.files.filter((_, i) => !present[i]);
        if (missing.length === 0) return set({ status: "ready", bytes: total() });
        return set({ status: "available", bytes: missing.reduce((sum, f) => sum + f.bytes, 0) });
      } catch {
        return set({ status: "unavailable" });
      }
    },
    download(signal) {
      running ??= fetchMissing(signal).finally(() => {
        running = null;
      });
      return running;
    },
    async remove() {
      if (!manifest) return;
      await removeCache(`${VOICES_PREFIX}${manifest.version}`);
      forgetSlowDevice();
      set({ status: "available", bytes: total() });
    },
    async read(name) {
      const hit = await (await open()).match(keyOf(name));
      if (!hit) throw new Error(`Voice file ${name} is not downloaded`);
      return hit.blob();
    },
    files: () => manifest?.files.map((f) => f.name) ?? [],
  };
  return api;
};
