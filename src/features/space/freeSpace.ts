import {
  BOOTH_CACHE,
  CODE_CACHE,
  MEDIA_CACHE,
  VOICES_PREFIX,
} from "@feat/broadcast/offline/cacheNames";
import { sendEvent } from "@shared/utils/analytics";

import { type Download, removeCache } from "@storage/deviceSpace";

/** Whether the "Free up space" window is open. It outlives the notice that opened it. */
let isOpen = false;
const listeners = new Set<() => void>();

export const setFreeSpaceOpen = (next: boolean): void => {
  isOpen = next;
  listeners.forEach((notify) => notify());
};
export const isFreeSpaceOpen = (): boolean => isOpen;
export const subscribeToFreeSpace = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export interface KeptDownload {
  item: Download;
  /** 0 when that could not be found out. */
  bytes: number;
}

const ITEMS: Download[] = ["voices", "offline_3d", "announcers"];

const cachesOf = async (item: Download): Promise<string[]> => {
  const all = await caches.keys();
  if (item === "voices") return all.filter((name) => name.startsWith(VOICES_PREFIX));
  const wanted = item === "announcers" ? [BOOTH_CACHE] : [CODE_CACHE, MEDIA_CACHE];
  return all.filter((name) => wanted.includes(name));
};

/** Goes by what the server said where it can: on a full disk Chrome may refuse to read a file. */
const sizeOf = async (file: Response): Promise<number> =>
  Number(file.headers.get("content-length")) ||
  (await file.blob().then(
    ({ size }) => size,
    () => 0,
  ));

/** What BlipIt has downloaded and can do without, the largest first. */
export const keptDownloads = async (): Promise<KeptDownload[]> => {
  if (typeof caches === "undefined") return [];
  const found: KeptDownload[] = [];
  for (const item of ITEMS) {
    const opened = await Promise.all((await cachesOf(item)).map((name) => caches.open(name)));
    const files = (await Promise.all(opened.map((cache) => cache.matchAll()))).flat();
    if (files.length === 0) continue;
    const sizes = await Promise.all(files.map(sizeOf));
    found.push({ item, bytes: sizes.reduce((sum, size) => sum + size, 0) });
  }
  return found.sort((a, b) => b.bytes - a.bytes);
};

/** @returns Whether it is gone. */
export const removeDownload = async (item: Download): Promise<boolean> => {
  if (item === "voices") {
    // Otherwise they would download again by themselves.
    const { declineStudioVoices } = await import("@feat/broadcast/voices/declineStudioVoices");
    declineStudioVoices();
  }
  const removed = await Promise.all((await cachesOf(item)).map(removeCache));
  if (removed.includes(false)) return false;
  sendEvent("storage_freed", { item });
  return true;
};
