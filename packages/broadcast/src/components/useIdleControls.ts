import * as React from "react";

const IDLE_MS = 4000;
/** Longer the first time, so a new viewer can read what is there. */
const FIRST_IDLE_MS = 8000;
/** Pixels a finger or mouse may wander and still be a tap. More is a drag, which looks around. */
const TAP_PX = 8;
/** A click this soon after the mouse brought the controls back meant to do just that. */
const SAME_GESTURE_MS = 600;

/** Away by themselves, or sent away by a tap. */
type Mode = "shown" | "idle" | "dismissed";

interface Options {
  /** The controls don't leave by themselves, as while the game is paused. A tap still hides them. */
  held: boolean;
  /** Nothing hides them, a tap neither: a decision waits or a panel is open. */
  locked: boolean;
  /** An automatic replay is on, or on its way. A tap then goes back to live, and must not hide anything too. */
  tapEndsReplay: boolean;
}

interface Press {
  x: number;
  y: number;
  shown: boolean;
  endsReplay: boolean;
}

/**
 * Whether the playback controls should step out of the picture. They leave after a while, and a
 * tap on the picture shows or hides them at once. Any key, a moving mouse or a press on something
 * other than the picture brings them back. `dismissed` says that the viewer sent them away.
 */
export const useIdleControls = (
  overlay: React.RefObject<HTMLElement | null>,
  options: Options,
): { idle: boolean; dismissed: boolean } => {
  const [mode, setMode] = React.useState<Mode>("shown");
  const latest = React.useRef({ ...options, mode });
  latest.current = { ...options, mode };
  const first = React.useRef(true);
  const held = options.held || options.locked;

  React.useEffect(() => {
    const stage = overlay.current?.parentElement;
    if (!stage) return;
    if (held) setMode("shown");
    let timer = 0;
    const arm = (delay = IDLE_MS) => {
      window.clearTimeout(timer);
      if (!held)
        timer = window.setTimeout(() => setMode((now) => (now === "shown" ? "idle" : now)), delay);
    };
    const wake = () => {
      setMode("shown");
      arm();
    };
    arm(first.current ? FIRST_IDLE_MS : IDLE_MS);
    first.current = false;

    let press: Press | null = null;
    /** Where a click hid the controls: a hand resting on the mouse must not bring them back. */
    let resting: { x: number; y: number } | null = null;
    let moused = -Infinity;
    const strayed = (from: { x: number; y: number }, { clientX, clientY }: PointerEvent) =>
      Math.hypot(clientX - from.x, clientY - from.y) > TAP_PX;

    // On the window, to come before an automatic replay ends with the same press.
    const down = (event: PointerEvent) => {
      const { target, isPrimary, button, clientX: x, clientY: y } = event;
      press = null;
      if (!(target instanceof Node) || !stage.contains(target)) return;
      if (!(target instanceof HTMLCanvasElement)) {
        wake();
        return;
      }
      const { mode: now, locked, tapEndsReplay } = latest.current;
      if (now === "shown") arm();
      // A second finger makes it a pinch.
      if (isPrimary && button === 0) {
        const justShown = performance.now() - moused < SAME_GESTURE_MS;
        const shown = now === "shown" && !locked && !justShown;
        press = { x, y, shown, endsReplay: tapEndsReplay };
      }
    };
    const move = (event: PointerEvent) => {
      if (press && strayed(press, event)) press = null;
      // A pen hovers on its way to and from a tap, which says nothing.
      if (event.pointerType !== "mouse") {
        if (latest.current.mode === "shown") arm();
        return;
      }
      if (press || (resting && !strayed(resting, event))) return;
      resting = null;
      if (latest.current.mode !== "shown") moused = performance.now();
      wake();
    };
    // Not on release: the click that follows would land on a button that has just appeared.
    const click = (event: MouseEvent) => {
      const tap = press;
      press = null;
      if (!tap || !(event.target instanceof HTMLCanvasElement)) return;
      resting = { x: tap.x, y: tap.y };
      if (tap.shown && !tap.endsReplay) setMode("dismissed");
      else wake();
    };
    window.addEventListener("pointerdown", down, true);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("click", click);
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", down, true);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("click", click);
      window.removeEventListener("keydown", wake);
    };
  }, [held, overlay]);

  return {
    idle: mode !== "shown" && !options.locked,
    dismissed: mode === "dismissed" && !options.locked,
  };
};
