import { downloadStep, track } from "@feat/broadcast/analytics/events";

import { keepInCache, NoSpaceError } from "@storage/deviceSpace";

import { CODE_CACHE, MEDIA_CACHE } from "./cacheNames";
import { isPage } from "./isPage";

/**
 * Keeps everything 3D Broadcast needs on the device. Nothing here runs until someone opens 3D or
 * asks for the download. The studio voices are a separate, much larger choice.
 */
interface OfflineFile {
  path: string;
  bytes: number;
  hash: string;
}
export interface OfflineList {
  files: OfflineFile[];
  /** The script the build's page starts with, which changes whenever any code does. */
  page?: string;
}

export type OfflineState =
  /** Not known yet, or this browser or build cannot keep a copy. */
  | { status: "unknown" }
  | { status: "available"; bytes: number }
  | { status: "saving"; loaded: number; bytes: number }
  | { status: "saved"; bytes: number }
  | { status: "failed"; bytes: number; noSpace?: boolean };

export const LIST = "broadcast/offline.json";
const AT_ONCE = 4;

export const url = (path: string): string => new URL(`${import.meta.env.BASE_URL}${path}`, location.href).href; // prettier-ignore
const cacheFor = (path: string): string => (path.startsWith("assets/") ? CODE_CACHE : MEDIA_CACHE);
const total = (files: readonly OfflineFile[]): number => files.reduce((n, f) => n + f.bytes, 0);

export const listIn = async (response: Response | undefined): Promise<OfflineList | null> => {
  if (!response?.ok) return null;
  const list = (await response.json().catch(() => null)) as OfflineList | null;
  return Array.isArray(list?.files) && list.files.length > 0 ? list : null;
};
export const savedList = async (): Promise<OfflineList | null> =>
  // Opening a cache makes it, and nobody who stays in Classic should have one.
  (await caches.has(MEDIA_CACHE))
    ? listIn(await (await caches.open(MEDIA_CACHE)).match(url(LIST)))
    : null;
const currentList = async (): Promise<OfflineList | null> =>
  listIn(await fetch(url(LIST), { cache: "no-cache" }).catch(() => undefined));

const same = (a: readonly OfflineFile[], b: readonly OfflineFile[]): boolean => {
  const known = new Set(a.map((f) => f.path + f.hash));
  return a.length === b.length && b.every((f) => known.has(f.path + f.hash));
};

/**
 * A tab left open across an update still runs the build before it. The newer build's files may not
 * suit it, so its own copy is left alone until the page is reloaded.
 */
export const isNewerThanPage = ({ page }: OfflineList): boolean => {
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  return Boolean(page && running && url(page) !== running);
};

let state: OfflineState = { status: "unknown" };
let running: Promise<void> | null = null;
/** Ends the download that is running. */
let stopper = new AbortController();
const listeners = new Set<() => void>();
const set = (next: OfflineState): void => {
  const step = downloadStep(state.status, next.status);
  state = next;
  listeners.forEach((notify) => notify());
  if (step) track("broadcast_download", { item: "offline_3d", step });
};

export const offlineState = (): OfflineState => state;
export const watchOffline = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

/** Finds out what is on the device and what this version of the game needs. */
export const checkOffline = async (): Promise<void> => {
  if (running || typeof caches === "undefined") return;
  const [saved, current] = await Promise.all([savedList(), currentList()]).catch(() => [
    null,
    null,
  ]);
  if (running) return;
  const wanted = current ?? saved;
  if (!wanted) return;
  const complete = saved !== null && (isNewerThanPage(wanted) || same(saved.files, wanted.files));
  set({ status: complete ? "saved" : "available", bytes: total(wanted.files) });
};

const save = async (): Promise<void> => {
  const current = await currentList();
  if (!current) {
    if (state.status === "available") set({ status: "failed", bytes: state.bytes });
    return;
  }
  const wanted = current.files;
  const bytes = total(wanted);
  const copy = await savedList();
  const saved = copy?.files ?? [];
  if (same(saved, wanted) || (copy && isNewerThanPage(current)))
    return set({ status: "saved", bytes });
  const had = new Set(saved.map((f) => f.path + f.hash));
  let loaded = 0;
  set({ status: "saving", loaded, bytes });
  const queue = [...wanted];
  const { signal } = stopper;
  let stopped = false;
  const work = async (): Promise<void> => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const cache = await caches.open(cacheFor(file.path));
      const kept = had.has(file.path + file.hash) && (await cache.match(url(file.path)));
      if (!kept) {
        const response = await fetch(url(file.path), { cache: "no-cache", signal });
        if (!response.ok) throw new Error(`${file.path}: ${response.status}`);
        if (isPage(response)) throw new Error(`${file.path}: not on the server`);
        await keepInCache(cache, url(file.path), response, "offline_3d");
      }
      loaded += file.bytes;
      if (stopped) return;
      set({ status: "saving", loaded, bytes });
    }
  };
  try {
    // Whoever removes the copy waits for the last file, so none of them may be left behind.
    const giveUp = (error: unknown) => {
      stopped = true;
      queue.length = 0;
      throw error;
    };
    const ends = Array.from({ length: AT_ONCE }, () => work().catch(giveUp));
    await Promise.allSettled(ends);
    await Promise.all(ends);
    signal.throwIfAborted();
    const media = await caches.open(MEDIA_CACHE);
    const list = new Response(JSON.stringify(current));
    await keepInCache(media, url(LIST), list, "offline_3d");
    // The page may still be running the version before this one, so its files stay one round longer.
    const keep = new Set(
      [LIST, ...wanted.map((f) => f.path), ...saved.map((f) => f.path)].map(url),
    );
    for (const name of [CODE_CACHE, MEDIA_CACHE]) {
      const cache = await caches.open(name);
      const stale = (await cache.keys()).filter((request) => !keep.has(request.url));
      await Promise.all(stale.map((request) => cache.delete(request)));
    }
    set({ status: "saved", bytes });
  } catch (error) {
    set({ status: "failed", bytes, noSpace: error instanceof NoSpaceError });
  }
};

/** Call it before removing the copy. Ends a download, and from then on 3D counts as not saved. */
export const stopOffline = async (): Promise<void> => {
  stopper.abort();
  await running;
  stopper = new AbortController();
  if ("bytes" in state) set({ status: "available", bytes: state.bytes });
};

/** Saves whatever is missing. Calling it again while it runs, or after a failure, is fine. */
export const saveOffline = (): Promise<void> => {
  if (typeof caches === "undefined") return Promise.resolve();
  running ??= save()
    .catch(() => {
      if ("bytes" in state) set({ status: "failed", bytes: state.bytes });
    })
    .finally(() => (running = null));
  return running;
};

/** Brings an existing copy up to date after the game itself was updated. */
export const refreshOffline = async (): Promise<void> => {
  if (typeof caches === "undefined" || !(await caches.has(MEDIA_CACHE))) return;
  if (await savedList()) await saveOffline();
};
