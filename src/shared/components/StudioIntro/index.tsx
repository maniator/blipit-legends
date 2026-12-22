import * as React from "react";

import { BIG_CHEW_SECONDS, createBigChew } from "./bigChew";
import { isIntroDue, markIntroSeen } from "./seen";
import { createIntroSound } from "./sound";
import { IntroDialog, LEAVING_MS, Picture, SkipButton, SkipHint } from "./styles";
import { setIntroPlaying } from "./turn";

/** Seconds the finished logo stays up. */
const HOLD = 0.4;
/** A page that is still loading can hold up a picture. The intro waits for it, but not forever. */
const LONGEST_STEP = 0.1;
const GIVE_UP_AFTER_MS = 7_000;
const SHARPEST = 2;

/** Plays the intro in the dialog. Returns a function that stops it. */
const play = (dialog: HTMLDialogElement, canvas: HTMLCanvasElement, onOver: () => void) => {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas to draw on");
  const draw = createBigChew(context);
  if (!dialog.open) dialog.showModal();

  const fit = () => {
    const sharpness = Math.min(window.devicePixelRatio || 1, SHARPEST);
    canvas.width = Math.round(canvas.clientWidth * sharpness);
    canvas.height = Math.round(canvas.clientHeight * sharpness);
  };
  fit();
  window.addEventListener("resize", fit);

  const sound = createIntroSound();
  let shown = 0;
  let last: number | null = null;
  const step = (now: number) => {
    // A tab in the background gets no pictures, so only an intro that is seen counts as seen.
    if (last === null && !markIntroSeen()) {
      onOver();
      return;
    }
    if (last !== null) shown += Math.min((now - last) / 1000, LONGEST_STEP);
    last = now;
    try {
      draw(Math.min(shown, BIG_CHEW_SECONDS));
    } catch {
      onOver();
      return;
    }
    sound.follow(shown);
    if (shown < BIG_CHEW_SECONDS + HOLD) request = requestAnimationFrame(step);
    else onOver();
  };
  let request = requestAnimationFrame(step);

  let giveUp = 0;
  const onVisibility = () => {
    window.clearTimeout(giveUp);
    if (document.hidden) sound.pause();
    else giveUp = window.setTimeout(onOver, GIVE_UP_AFTER_MS);
  };
  onVisibility();
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    cancelAnimationFrame(request);
    window.clearTimeout(giveUp);
    window.removeEventListener("resize", fit);
    document.removeEventListener("visibilitychange", onVisibility);
    sound.stop();
  };
};

/** The studio's intro, on top of the app while that loads as usual underneath. */
const StudioIntro: React.FunctionComponent = () => {
  const [stage, setStage] = React.useState<"playing" | "leaving" | "gone">(() =>
    isIntroDue() ? "playing" : "gone",
  );
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  // Before the first paint, or the home screen would show for a moment.
  React.useLayoutEffect(() => {
    if (stage !== "playing" || !dialogRef.current || !canvasRef.current) return;
    try {
      const stop = play(dialogRef.current, canvasRef.current, () => setStage("leaving"));
      setIntroPlaying(true);
      return () => {
        stop();
        setIntroPlaying(false);
      };
    } catch {
      // The game matters more than its intro.
      setStage("gone");
    }
  }, [stage]);

  React.useEffect(() => {
    if (stage !== "leaving") return;
    const timer = window.setTimeout(() => setStage("gone"), LEAVING_MS);
    return () => window.clearTimeout(timer);
  }, [stage]);

  if (stage === "gone") return null;
  return (
    <IntroDialog
      ref={dialogRef}
      $leaving={stage === "leaving"}
      aria-label="Gumlark presents BlipIt"
      onClose={() => setStage("gone")}
      data-testid="studio-intro"
    >
      <SkipButton type="button" onClick={() => setStage("leaving")}>
        <Picture ref={canvasRef} />
        <SkipHint>Skip intro</SkipHint>
      </SkipButton>
    </IntroDialog>
  );
};

export default StudioIntro;
