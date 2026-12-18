import * as React from "react";

import { breakpoints } from "@shared/utils/mediaQueries";

/** Bring the first picture into view after loading. A viewer who scrolled
 * to another panel meanwhile keeps their position, as does a manager. */
export function useFrameField({
  viewport,
  ready,
  hasDecision,
}: {
  viewport: React.RefObject<HTMLElement | null>;
  ready: boolean;
  hasDecision: boolean;
}) {
  const initialScroll = React.useRef(window.scrollY);
  const settled = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!ready || settled.current) return;
    settled.current = true;
    if (
      hasDecision ||
      document.fullscreenElement ||
      window.innerWidth >= breakpoints.desktop ||
      window.scrollY !== initialScroll.current
    )
      return;

    const field = viewport.current;
    if (!field) return;
    const rect = field.getBoundingClientRect();
    if (rect.top >= 0 && rect.bottom > window.innerHeight) {
      field.scrollIntoView({ block: rect.height > window.innerHeight ? "start" : "nearest" });
    }
  }, [viewport, ready, hasDecision]);
}
