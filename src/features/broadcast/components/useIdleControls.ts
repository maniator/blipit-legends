import * as React from "react";

const IDLE_MS = 4000;
/** Longer the first time, so a new viewer can read what is there. */
const FIRST_IDLE_MS = 8000;

/**
 * Whether the playback controls should step out of the picture. A touch or pointer movement on
 * the stage, or any key, brings them back. `held` keeps them up.
 */
export const useIdleControls = (
  overlay: React.RefObject<HTMLElement | null>,
  held: boolean,
): boolean => {
  const [idle, setIdle] = React.useState(false);
  const first = React.useRef(true);

  React.useEffect(() => {
    if (held) {
      setIdle(false);
      return;
    }
    const stage = overlay.current?.parentElement;
    let timer = 0;
    const arm = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), delay);
    };
    const wake = () => {
      setIdle(false);
      arm(IDLE_MS);
    };
    arm(first.current ? FIRST_IDLE_MS : IDLE_MS);
    first.current = false;
    stage?.addEventListener("pointerdown", wake);
    stage?.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(timer);
      stage?.removeEventListener("pointerdown", wake);
      stage?.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [held, overlay]);

  return idle && !held;
};
