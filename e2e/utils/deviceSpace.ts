import type { Page } from "@playwright/test";

/** From now on nothing fits on the device any more, or it does again. */
export const setFull = (page: Page, full: boolean) =>
  page.evaluate((value) => Object.assign(window, { deviceIsFull: value }), full);

/** Fails writes to databases and caches as Chrome does on a full disk. A real one takes a disk of its own. */
export const useDeviceThatCanFill = (page: Page) =>
  page.addInitScript(() => {
    const isFull = () => (window as { deviceIsFull?: boolean }).deviceIsFull;
    const put = Cache.prototype.put;
    Cache.prototype.put = async function (...args: Parameters<typeof put>) {
      if (isFull()) throw new DOMException("Unexpected internal error.", "UnknownError");
      return put.apply(this, args);
    };
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: Parameters<typeof real>) {
      if (args[1] === "readwrite" && isFull()) {
        throw new DOMException("Encountered full disk", "QuotaExceededError");
      }
      return real.apply(this, args);
    };
  });
