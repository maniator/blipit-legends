import * as React from "react";

const LOOK_MS = 250;

/**
 * True while an element is not displayed, is scrolled away or something lies over it. Asking the browser what is
 * at its middle covers every cause at once, dialogs and sheets included; no event reports them all.
 */
export const useOutOfSight = (
  ref: React.RefObject<HTMLElement | null>,
  active: boolean,
): boolean => {
  const [hidden, setHidden] = React.useState(false);
  React.useEffect(() => {
    if (!active) return;
    const look = () => {
      const element = ref.current;
      if (element && getComputedStyle(element).display === "none") {
        setHidden(true);
        return;
      }
      const box = element?.getBoundingClientRect();
      if (!element || !box?.width || !box.height) return;
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      setHidden(!element.contains(top));
    };
    look();
    const timer = setInterval(look, LOOK_MS);
    return () => {
      clearInterval(timer);
      setHidden(false);
    };
  }, [ref, active]);
  return hidden;
};
