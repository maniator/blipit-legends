import * as React from "react";

import { BIG_CHEW_SECONDS, createBigChew } from "./bigChew";
import { isIntroDue, markIntroSeen } from "./seen";
import { IntroDialog, LEAVING_MS, Picture, SkipButton, SkipHint } from "./styles";

/** Seconds the finished logo stays up. */
const HOLD = 0.4;
/** A page that is still loading can hold up a picture. The intro waits for it, but not forever. */
const LONGEST_STEP = 0.1;
const GIVE_UP_AFTER_MS = 7_000;
const SHARPEST = 2;

/**
 * The studio's intro, on top of the app while that loads as usual underneath. It has no sound:
 * browsers allow none before the first tap, and a tap skips it.
 */
const StudioIntro: React.FunctionComponent = () => {
  const [stage, setStage] = React.useState<"playing" | "leaving" | "gone">(() =>
    isIntroDue() ? "playing" : "gone",
  );
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  // Before the first paint, or the home screen would show for a moment.
  React.useLayoutEffect(() => {
    if (stage !== "playing") return;
    const dialog = dialogRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!dialog || !canvas || !context || !markIntroSeen()) {
      setStage("gone");
      return;
    }
    if (!dialog.open) dialog.showModal();

    const fit = () => {
      const sharpness = Math.min(window.devicePixelRatio || 1, SHARPEST);
      canvas.width = Math.round(canvas.clientWidth * sharpness);
      canvas.height = Math.round(canvas.clientHeight * sharpness);
    };
    fit();
    window.addEventListener("resize", fit);

    const draw = createBigChew(context);
    let shown = 0;
    let last: number | null = null;
    let request = requestAnimationFrame(function step(now) {
      if (last !== null) shown += Math.min((now - last) / 1000, LONGEST_STEP);
      last = now;
      draw(Math.min(shown, BIG_CHEW_SECONDS));
      if (shown < BIG_CHEW_SECONDS + HOLD) request = requestAnimationFrame(step);
      else setStage("leaving");
    });
    const giveUp = window.setTimeout(() => setStage("leaving"), GIVE_UP_AFTER_MS);
    return () => {
      cancelAnimationFrame(request);
      window.clearTimeout(giveUp);
      window.removeEventListener("resize", fit);
    };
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
      <SkipButton type="button" aria-label="Skip intro" onClick={() => setStage("leaving")}>
        <Picture ref={canvasRef} />
        <SkipHint>Tap to skip</SkipHint>
      </SkipButton>
    </IntroDialog>
  );
};

export default StudioIntro;
