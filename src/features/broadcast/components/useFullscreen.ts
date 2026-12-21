import * as React from "react";

import { appLog } from "@shared/utils/logger";

export interface FullscreenState {
  active: boolean;
  /**
   * True when the browser cannot put an element in fullscreen (iPhone Safari). The stage
   * should then cover the viewport itself: `position: fixed; inset: 0; height: 100dvh`.
   */
  fillsViewport: boolean;
  toggle: () => void;
}

/** Fullscreen for the broadcast stage, so the canvas and every overlay control go together. */
export const useFullscreen = (stageRef: React.RefObject<HTMLElement | null>): FullscreenState => {
  const [native, setNative] = React.useState(false);
  const [filling, setFilling] = React.useState(false);

  React.useEffect(() => {
    const sync = () =>
      setNative(stageRef.current !== null && document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [stageRef]);

  // The picture runs up behind the camera cutout; the controls keep clear with safe-area insets.
  React.useEffect(() => {
    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!viewport || !(native || filling)) return;
    const { content } = viewport;
    viewport.content = `${content}, viewport-fit=cover`;
    return () => {
      viewport.content = content;
    };
  }, [native, filling]);

  React.useEffect(() => {
    if (!filling) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setFilling(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filling]);

  const toggle = React.useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (filling) {
      setFilling(false);
    } else if (document.fullscreenElement === stage) {
      document.exitFullscreen().catch((err) => appLog.warn("exitFullscreen failed", err));
    } else if (document.fullscreenEnabled && typeof stage.requestFullscreen === "function") {
      stage.requestFullscreen().catch((err) => {
        appLog.warn("requestFullscreen refused; filling the viewport instead", err);
        setFilling(true);
      });
    } else {
      setFilling(true);
    }
  }, [filling, stageRef]);

  return { active: native || filling, fillsViewport: filling, toggle };
};
