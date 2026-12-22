import { _alertVolume, _setHomeMasterGain } from "./audio";
import { HOME_BEAT, scheduleHomePass } from "./homeMusicNotes";
import { loadHomeTheme, playHomeTheme } from "./homeTheme";

// ---------------------------------------------------------------------------
// Home screen looping background music
// ---------------------------------------------------------------------------

/** Total loop length in seconds (16 beats × 0.5 s/beat = 8 s). */
export const HOME_LOOP_DURATION = 16 * HOME_BEAT;
/** The recording opens with a drum roll, so it only needs a fade short enough to avoid a click. */
export const HOME_THEME_FADE_IN_SEC = 0.05;
/** Seconds to ramp the master gain from 0 → target when the simple version starts. */
export const HOME_FADE_IN_SEC = 1.5;
/** Seconds to ramp the master gain from current → 0 on stop. */
export const HOME_FADE_OUT_SEC = 0.8;
/** Extra ms to wait after the fade-out ramp ends before closing the AudioContext. */
const FADE_OUT_BUFFER_MS = 50;

let _homeCtx: AudioContext | null = null;
let _localMasterGain: GainNode | null = null;
let _homeLoopId: ReturnType<typeof setTimeout> | null = null;
/** Removes document interaction listeners added for autoplay-policy recovery. */
let _homeCleanup: (() => void) | null = null;

/** Quiet while the app is out of sight: nobody expects a home screen to play in their pocket. */
const onVisibilityChange = (): void => {
  if (!_homeCtx) return;
  const change = document.hidden ? _homeCtx.suspend() : _homeCtx.resume();
  change.catch(() => {});
};

/**
 * Start looping home-screen music: the recorded theme, or its simple built-in version when the
 * recording can't be loaded. Volume is controlled by alert volume via master gain.
 */
export const startHomeScreenMusic = (): void => {
  stopHomeScreenMusic();
  if (_alertVolume === 0) return;
  try {
    const Ctx: typeof AudioContext =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    _homeCtx = new Ctx();
    _localMasterGain = _homeCtx.createGain();
    // Start silent; fade-in applied once the context is running.
    _localMasterGain.gain.value = 0;
    _localMasterGain.connect(_homeCtx.destination);
    _setHomeMasterGain(_localMasterGain);

    const loopFrom = (loopStart: number): void => {
      if (!_homeCtx || !_localMasterGain) return;
      // Clamp to avoid scheduling notes in the past (background-tab throttling can delay timers).
      const effectiveStart = Math.max(loopStart, _homeCtx.currentTime + 0.01);
      try {
        scheduleHomePass(_homeCtx, _localMasterGain, effectiveStart);
      } catch {
        // Ignore scheduling errors (e.g. context closed mid-loop or browser rejection).
        return;
      }
      // Use effectiveStart as the loop boundary so the next pass is scheduled relative to the
      // actual scheduled audio start, not the (possibly stale) original loopStart value.
      const loopEnd = effectiveStart + HOME_LOOP_DURATION;
      const msUntilPreschedule = (loopEnd - _homeCtx.currentTime - 0.15) * 1000;
      _homeLoopId = setTimeout(
        () => {
          if (_homeCtx) loopFrom(loopEnd);
        },
        Math.max(0, msUntilPreschedule),
      );
    };

    const fadeIn = (seconds: number): number => {
      const now = _homeCtx?.currentTime ?? 0;
      _localMasterGain?.gain.setValueAtTime(0, now);
      _localMasterGain?.gain.linearRampToValueAtTime(_alertVolume, now + seconds);
      return now;
    };

    const ctx = _homeCtx;
    const out = _localMasterGain;
    const startPlaying = async (): Promise<void> => {
      const theme = await loadHomeTheme(ctx).catch(() => null);
      // Muted, or gone to a game, while it was loading.
      if (_homeCtx !== ctx) return;
      if (theme) {
        fadeIn(HOME_THEME_FADE_IN_SEC);
        playHomeTheme(ctx, out, theme);
      } else {
        loopFrom(fadeIn(HOME_FADE_IN_SEC));
      }
    };

    // Single entry point for starting the music — called when the context reaches "running",
    // which also happens each time the app comes back into view.
    let started = false;
    const onContextRunning = (): void => {
      if (_homeCtx !== ctx || ctx.state !== "running" || started) return;
      started = true;
      _homeCleanup?.();
      _homeCleanup = null;
      startPlaying().catch(() => {
        // Playing failed (e.g. context closed mid-start) — silently ignore.
      });
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // onstatechange fires on every state transition (suspended → running, running → closed, …).
    // We explicitly filter for "running" inside onContextRunning, so non-running transitions
    // (e.g. running → closed triggered by stopHomeScreenMusic) are harmlessly ignored.
    // This is more reliable than relying solely on the resume() promise — Chrome can resolve
    // resume() while the context is still suspended if there is no user gesture yet.
    _homeCtx.onstatechange = () => onContextRunning();

    // Kick off a resume attempt. In autoplay-allowed environments the context is already
    // running and onContextRunning() will fire immediately via onstatechange (or the explicit
    // call below). In autoplay-blocked browsers this is a no-op until a user gesture unlocks
    // it; the interaction listeners below then call resume() again to trigger the transition.
    _homeCtx.resume().catch(() => {});

    if (_homeCtx.state === "running") {
      // Context already running (autoplay allowed) — start the loop right now.
      onContextRunning();
    } else {
      // Context is suspended (autoplay blocked). Install listeners so the very next user
      // gesture calls resume(), which transitions state and fires onstatechange → onContextRunning.
      // Listeners are intentionally NOT removed here — cleanup happens inside onContextRunning
      // once the context is confirmed "running", ensuring a retry is possible if the first
      // gesture triggers resume() but the context remains suspended.
      const onInteraction = () => {
        _homeCtx?.resume().catch(() => {});
      };
      const cleanup = () => {
        document.removeEventListener("click", onInteraction);
        document.removeEventListener("keydown", onInteraction);
        document.removeEventListener("touchstart", onInteraction);
      };
      _homeCleanup = cleanup;
      document.addEventListener("click", onInteraction);
      document.addEventListener("keydown", onInteraction);
      document.addEventListener("touchstart", onInteraction);
    }
  } catch {
    // AudioContext unavailable — silently ignore
  }
};

/** Stop and tear down the home-screen music with a short fade-out. */
export const stopHomeScreenMusic = (): void => {
  document.removeEventListener("visibilitychange", onVisibilityChange);
  _homeCleanup?.();
  _homeCleanup = null;
  _setHomeMasterGain(null);
  if (_homeLoopId !== null) {
    clearTimeout(_homeLoopId);
    _homeLoopId = null;
  }
  if (_homeCtx && _localMasterGain) {
    // Capture in local variables so the setTimeout closure uses them after nulling the module refs.
    const ctx = _homeCtx;
    const gain = _localMasterGain;
    // Clear onstatechange so it doesn't fire on the subsequent close() transition.
    ctx.onstatechange = null;
    _homeCtx = null;
    _localMasterGain = null;
    // Freeze the gain at its current value (handles mid-fade-in ramps), then ramp to silence.
    // cancelAndHoldAtTime is not universally supported; fall back to cancelScheduledValues +
    // setValueAtTime so stopHomeScreenMusic never throws on partial Web Audio implementations.
    const now = ctx.currentTime;
    const param = gain.gain;
    try {
      if (typeof param.cancelAndHoldAtTime === "function") {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
      param.linearRampToValueAtTime(0, now + HOME_FADE_OUT_SEC);
    } catch {
      // Swallow any Web Audio errors — stopping home-screen music must never crash the app.
    }
    setTimeout(
      () => {
        try {
          ctx.close().catch(() => {});
        } catch {
          // Ignore close() failures during route transitions.
        }
      },
      HOME_FADE_OUT_SEC * 1000 + FADE_OUT_BUFFER_MS,
    );
  } else {
    if (_homeCtx) {
      const ctx = _homeCtx;
      _homeCtx = null;
      _localMasterGain = null;
      ctx.onstatechange = null;
      if (typeof ctx.close === "function") {
        try {
          ctx.close().catch(() => {});
        } catch {
          // Ignore close() failures during route transitions.
        }
      }
    }
  }
};
