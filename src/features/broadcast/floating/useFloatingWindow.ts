import * as React from "react";

import { appLog } from "@shared/utils/logger";

import type { FloatingInfo } from "./drawFloatingFrame";
import { coverCrop, drawFloatingGraphics, floatingSize } from "./drawFloatingFrame";

/**
 * Whether the game can float over other tabs and apps here. The window shows a video, so this
 * needs video Picture-in-Picture and a canvas that can feed one. Safari has both but freezes
 * such a video as soon as the page is left (WebKit bug 215161), which defeats the purpose.
 */
export const canFloat = (): boolean =>
  document.pictureInPictureEnabled === true &&
  typeof HTMLVideoElement.prototype.requestPictureInPicture === "function" &&
  typeof HTMLCanvasElement.prototype.captureStream === "function" &&
  !("webkitSetPresentationMode" in HTMLVideoElement.prototype);

interface Session {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  video: HTMLVideoElement;
  painted: number;
}

const FRAME_MS = 1000 / 30;
/** Animation frames arrive a little early or late; do not drop every other one for that. */
const SLACK_MS = 4;

export interface FloatingWindow {
  supported: boolean;
  active: boolean;
  /** Set when the browser refused to open the window. */
  failed: boolean;
  toggle: () => void;
  /** Copies a frame. Call it in the same task that drew `source`, before WebGL clears it. */
  paint: (source: HTMLCanvasElement) => void;
  /** Size of the floating picture while it is open. */
  size: () => { width: number; height: number } | null;
}

interface Options {
  /** Element the hidden video lives in. */
  host: React.RefObject<HTMLElement | null>;
  info: FloatingInfo;
  onPausedChange: (paused: boolean) => void;
}

/** Shows the live game in the browser's Picture-in-Picture window. */
export const useFloatingWindow = ({ host, info, onPausedChange }: Options): FloatingWindow => {
  const [supported] = React.useState(canFloat);
  const [active, setActive] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const session = React.useRef<Session | null>(null);
  const latest = React.useRef({ info, onPausedChange });
  latest.current = { info, onPausedChange };

  const close = React.useCallback(() => {
    const open = session.current;
    if (!open) return;
    session.current = null;
    if (document.pictureInPictureElement === open.video)
      void document.exitPictureInPicture().catch(() => {});
    (open.video.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
    open.video.srcObject = null;
    open.video.remove();
    setActive(false);
  }, []);

  const open = React.useCallback(async () => {
    const parent = host.current;
    if (!parent) return;
    const canvas = document.createElement("canvas");
    const size = floatingSize({ width: parent.clientWidth, height: parent.clientHeight });
    Object.assign(canvas, size);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("no 2D canvas");
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-hidden", "true");
    video.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
    parent.append(video);
    const current: Session = { canvas, context, video, painted: 0 };
    session.current = current;
    video.srcObject = canvas.captureStream();
    // The stream only starts once something is drawn.
    drawFloatingGraphics(context, canvas, latest.current.info);
    video.addEventListener("leavepictureinpicture", close, { once: true });
    await video.play();
    await video.requestPictureInPicture();
    if (session.current === current) setActive(true);
    else void document.exitPictureInPicture().catch(() => {});
  }, [close, host]);

  const toggle = React.useCallback(() => {
    if (session.current) {
      close();
      return;
    }
    setFailed(false);
    open().catch((error: unknown) => {
      appLog.warn("[broadcast] floating window refused:", error);
      close();
      setFailed(true);
    });
  }, [close, open]);

  React.useEffect(() => close, [close]);

  // The play/pause button in the floating window.
  React.useEffect(() => {
    const media = navigator.mediaSession;
    if (!active || !media) return;
    media.setActionHandler("play", () => latest.current.onPausedChange(false));
    media.setActionHandler("pause", () => latest.current.onPausedChange(true));
    return () => {
      media.setActionHandler("play", null);
      media.setActionHandler("pause", null);
      media.playbackState = "none";
    };
  }, [active]);
  React.useEffect(() => {
    if (active && navigator.mediaSession)
      navigator.mediaSession.playbackState = info.paused ? "paused" : "playing";
  }, [active, info.paused]);

  const paint = React.useCallback((source: HTMLCanvasElement) => {
    const current = session.current;
    const now = performance.now();
    if (!current || !source.width || now - current.painted < FRAME_MS - SLACK_MS) return;
    current.painted = now;
    const { canvas, context } = current;
    context.drawImage(source, ...coverCrop(source, canvas), 0, 0, canvas.width, canvas.height);
    drawFloatingGraphics(context, canvas, latest.current.info);
  }, []);

  const size = React.useCallback(() => {
    const canvas = session.current?.canvas;
    return canvas ? { width: canvas.width, height: canvas.height } : null;
  }, []);

  return { supported, active, failed, toggle, paint, size };
};
