import { sendEvent } from "@shared/utils/analytics";

import { onOutOfSpace } from "@storage/deviceSpace";

const BYTES_PER_STEP = 10_000_000;
const MEGABYTES_PER_STEP = 10;

/**
 * Tells PostHog what didn't fit on the device, once per kind and page load, with a rough idea of
 * how much of the space is ours. Returns what stops it.
 */
export const reportFull = (): (() => void) => {
  const reported = new Set<string>();
  return onOutOfSpace((what) => {
    if (reported.has(what)) return;
    reported.add(what);
    void (async () => {
      const { usage } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
      const used = usage === undefined ? undefined : Math.round(usage / BYTES_PER_STEP);
      sendEvent("storage_full", {
        what,
        ...(used !== undefined && { used_mb: used * MEGABYTES_PER_STEP }),
      });
    })();
  });
};
