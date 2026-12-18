/** One live presentation. A floating video has no Window of its own.
 * In-app miniatures still follow the source document's visibility. */
type Output = Window | "video" | null;
let output: Output = null;
const subscribers = new Set<() => void>();
const videoInterval = 1000 / 20;

/** The adaptive renderer must use the same budget as the floating clock. */
export function floatingFrameBudget() {
  return output === "video" && document.hidden ? videoInterval : 1000 / 30;
}

function notify() {
  for (const listener of subscribers) listener();
}

export function setFloatingWindow(target: Output) {
  if (target === output) return;
  if (output && output !== "video") {
    output.removeEventListener("pagehide", detached);
    output.document.removeEventListener("visibilitychange", notify);
  }
  output = target;
  if (target && target !== "video") {
    target.addEventListener("pagehide", detached);
    target.document.addEventListener("visibilitychange", notify);
  }
  notify();
}

function detached() {
  setFloatingWindow(null);
}

export function hasExternalBroadcast() {
  return output === "video" || !!(output && !output.closed && !output.document.hidden);
}

export function broadcastHidden() {
  return typeof document !== "undefined" && document.hidden && !hasExternalBroadcast();
}

/** Only presentation clients follow the floating output. Device wake locks,
 * page storage and manager prompts still follow the real tab. */
export function onBroadcastVisibility(listener: () => void) {
  if (!subscribers.size) document.addEventListener("visibilitychange", notify);
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
    if (!subscribers.size) document.removeEventListener("visibilitychange", notify);
  };
}

/** Select a single clock per frame. A hidden opener's rAF can stop even
 * while a video PiP window remains visible. Use a modest timer in that
 * case and allow the OS to throttle or suspend it. Never run a catch-up loop. */
export function requestBroadcastFrame(callback: FrameRequestCallback): () => void {
  const target = output;
  if (target === "video" && document.hidden) {
    const timer = window.setTimeout(() => callback(performance.now()), videoInterval);
    return () => window.clearTimeout(timer);
  }
  if (target && target !== "video" && !target.closed && !target.document.hidden) {
    // The child has a different time origin from the opener.
    const id = target.requestAnimationFrame(() => callback(performance.now()));
    return () => target.cancelAnimationFrame(id);
  }
  const id = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(id);
}
