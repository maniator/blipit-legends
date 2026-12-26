import * as React from "react";

import { useLocation } from "react-router";
import { useTheme } from "styled-components";

interface Spot {
  elementId: string;
  /** Distance from the top of the screen when it was tapped. */
  top: number;
}

/** One spot per visit to a page. Going back returns to the same visit, also after a reload. */
const storageKey = (visit: string) => `returnToSpot:${visit}`;

const takeSpot = (visit: string): Spot | null => {
  try {
    const saved = sessionStorage.getItem(storageKey(visit));
    return saved ? (JSON.parse(saved) as Spot) : null;
  } catch {
    return null;
  }
};

const forgetSpot = (visit: string) => {
  try {
    sessionStorage.removeItem(storageKey(visit));
  } catch {
    // Without storage there was nothing to forget.
  }
};

const keepSpot = (visit: string, spot: Spot) => {
  try {
    sessionStorage.setItem(storageKey(visit), JSON.stringify(spot));
  } catch {
    // Without storage the page opens at the top, as it would anyway.
  }
};

/**
 * Brings a long page back to where it was when something on it was opened. What was tapped is
 * put back where it was on the screen, or as close as the screen allows after turning the phone.
 *
 * Put `pageRef` on the page's container and call `rememberSpot` with the id of what is opened.
 *
 * @param shownItems How many items the page shows now, 0 while it loads. The items can arrive
 *   after the first render, so each change is another chance to find the one that was tapped.
 */
export const useReturnToSpot = (shownItems: number) => {
  const { key } = useLocation();
  const { sizes } = useTheme();
  const pageRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const spot = shownItems > 0 ? takeSpot(key) : null;
    const element = spot && document.getElementById(spot.elementId);
    if (!element) return;
    forgetSpot(key);
    const lowestTop =
      window.innerHeight - parseInt(sizes.bottomBar, 10) - element.getBoundingClientRect().height;
    const header = document.documentElement.style.getPropertyValue("--header-height");
    const top = Math.max(parseFloat(header) || 0, Math.min(spot.top, lowestTop));
    const distance = () => element.getBoundingClientRect().top - top;
    // On phones the page itself scrolls, on wider screens the window does.
    pageRef.current?.scrollBy(0, distance());
    window.scrollBy(0, distance());
  }, [shownItems, key, sizes.bottomBar]);

  const rememberSpot = React.useCallback(
    (elementId: string) => {
      const element = document.getElementById(elementId);
      if (element) keepSpot(key, { elementId, top: element.getBoundingClientRect().top });
    },
    [key],
  );

  return { pageRef, rememberSpot };
};
