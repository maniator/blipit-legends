/**
 * Sends events to Google Analytics, which src/index.html loads on the live site only. Everywhere
 * else, and when it is blocked or the device is offline, this does nothing.
 *
 * Never send anything a person typed or named: no players, teams, saves or seeds. Describe each
 * event in a typed list such as `@feat/broadcast/analytics/events` instead of calling this.
 */
export type EventValue = string | number | boolean;
export type EventParams = Record<string, EventValue>;

declare global {
  interface Window {
    gtag?: (command: "event", name: string, params: EventParams) => void;
  }
}

/**
 * A mistake in a loop must not flood the reports. Counted per event name and page load, with
 * room for someone who skips every play of a few games.
 */
export const MOST_PER_NAME = 1000;
/** Codes only: a second check behind the typed lists, which stops most names and sentences. */
const CODE = /^[a-z0-9_]{1,40}$/;
const LATEST_MS = 2000;

let waiting: [string, EventParams][] = [];
let listening = false;
const sent = new Map<string, number>();

const flush = (): void => {
  const batch = waiting;
  waiting = [];
  for (const [name, params] of batch) {
    try {
      window.gtag?.("event", name, params);
    } catch {
      // Statistics are never worth an error in the game.
    }
  }
};

/** Leaves the current frame alone. A page being hidden may never get another chance, though. */
const schedule = (): void => {
  if (document.hidden) flush();
  else if (typeof window.requestIdleCallback === "function")
    window.requestIdleCallback(flush, { timeout: LATEST_MS });
  else window.setTimeout(flush, 0);
};

const allowed = ([, value]: [string, EventValue]): boolean =>
  typeof value === "string"
    ? CODE.test(value)
    : typeof value === "boolean" || Number.isFinite(value);

export const sendEvent = (name: string, params: EventParams = {}): void => {
  if (typeof window.gtag !== "function" || !navigator.onLine) return;
  const count = sent.get(name) ?? 0;
  if (count >= MOST_PER_NAME) return;
  sent.set(name, count + 1);
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => document.hidden && flush());
  }
  waiting.push([name, Object.fromEntries(Object.entries(params).filter(allowed))]);
  if (waiting.length === 1 || document.hidden) schedule();
};
