/**
 * Sends events to PostHog through public/visits.js, which leaves out tests, previews and robots.
 * Then, and when it is blocked or the device is offline, this does nothing.
 *
 * Never send anything a person typed or named: no players, teams, saves or seeds. Describe each
 * event with fixed codes, and list it in docs/analytics.md.
 */
export type EventValue = string | number | boolean;
export type EventParams = Record<string, EventValue>;

/** What `public/visits.js` offers the game. */
export interface Reporter {
  (name: string, params: object, page: string): void;
  environment: "production" | "staging" | "preview";
  /** Whether the player lets us remember the device and record. Undefined until they are asked. */
  answer?: "yes" | "no";
  setAnswer: (answer: "yes" | "no") => void;
  /** Looks up the answer again, which another tab may have changed. */
  readAnswer: () => void;
  /** The random id of this visit, and the one kept for a player who said yes. */
  readonly visit: string;
  visitor?: string;
  follow: (visit: string) => void;
  project: { token: string; server: string };
}

declare global {
  interface Window {
    blipitReport?: Reporter;
    /** From `public/visits.js`: keeps tests, previews and robots out of Vercel Analytics. */
    webAnalyticsBeforeSend?: <Event>(event: Event) => Event | null;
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

let waiting: [name: string, params: EventParams, page: string][] = [];
/** The route that is open. Kept up to date even when nothing can be sent. */
let page = "/";
let listening = false;
const sent = new Map<string, number>();

const flush = (): void => {
  const batch = waiting;
  waiting = [];
  for (const event of batch) {
    try {
      window.blipitReport?.(...event);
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

const send = (name: string, params: EventParams): void => {
  if (typeof window.blipitReport !== "function" || !navigator.onLine) return;
  const count = sent.get(name) ?? 0;
  if (count >= MOST_PER_NAME) return;
  sent.set(name, count + 1);
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => document.hidden && flush());
  }
  waiting.push([name, params, page]);
  if (waiting.length === 1 || document.hidden) schedule();
};

export const sendEvent = (name: string, params: EventParams = {}): void =>
  send(name, Object.fromEntries(Object.entries(params).filter(allowed)));

export const openRoute = (): string => page;

/** For pages that count themselves. Pass the route as it is written, never a real id. */
export const setOpenRoute = (route: string): void => {
  page = route;
};

/** A page was opened. Pass the route as it is written, `/teams/:teamId/edit`, never a real id. */
export const sendPageView = (route: string): void => {
  setOpenRoute(route);
  send("$pageview", {});
};
