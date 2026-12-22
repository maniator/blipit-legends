import { _alertVolume, _setHomeMasterGain } from "./audio";
import { HOME_BEAT, scheduleHomePass } from "./homeMusicNotes";
import { loadHomeTheme, playHomeTheme } from "./homeTheme";
import { findThemePlace, leaveThemePlace } from "./themePlace";

// ---------------------------------------------------------------------------
// Home screen looping background music
// ---------------------------------------------------------------------------

/** Total loop length in seconds (16 beats × 0.5 s/beat = 8 s). */
export const HOME_LOOP_DURATION = 16 * HOME_BEAT;
/** The recording opens with a drum roll, so it only needs a fade short enough to avoid a click. */
export const HOME_THEME_FADE_IN_SEC = 0.05;
/** Carrying on in the middle of the theme needs a softer start than its own opening. */
export const HOME_THEME_CARRY_ON_FADE_SEC = 0.4;
/** On a connection slower than this, the simple version plays instead. */
export const HOME_THEME_WAIT_MS = 4000;
/** Seconds to ramp the master gain from 0 → target when the simple version starts. */
export const HOME_FADE_IN_SEC = 1.5;
/** Seconds to ramp the master gain from current → 0 on stop. */
export const HOME_FADE_OUT_SEC = 0.8;
/** Extra ms to wait after the fade-out ramp ends before closing the AudioContext. */
const FADE_OUT_BUFFER_MS = 50;

let _homeCtx: AudioContext | null = null;
let _localMasterGain: GainNode | null = null;
let _homeLoopId: ReturnType<typeof setTimeout> | null = null;

let _themeUrl = "";
let _themeSeconds: () => number = () => 0;

let _onFirstSound: () => void = () => {};

/** Not from a page that stayed silent, such as `/help`, which only passes a visitor on to the help. */
const leavePlace = (): void => {
  if (_homeCtx?.state !== "running" && !findThemePlace()) return;
  leaveThemePlace({ url: _themeUrl, seconds: _themeSeconds() });
};

/** A page kept by the browser comes back as it was left, but the theme has moved on since. */
const carryOnAfterReturn = (event: PageTransitionEvent): void => {
  if (!event.persisted) return;
  // At once: a fade-out would be heard on top of the new start.
  _homeCtx?.close().catch(() => {});
  startHomeScreenMusic(_themeUrl, _onFirstSound);
};

/** Browsers hold sound back until one of these. */
const GESTURES = ["click", "keydown", "touchstart"] as const;

/**
 * Lets the music run in view and pauses it out of sight: nobody expects a home screen to play in
 * their pocket. Also runs on every tap, because sound can stay stopped after a phone call.
 */
const runWhileVisible = (): void => {
  if (!_homeCtx) return;
  if (document.hidden) _homeCtx.suspend().catch(() => {});
  else if (_homeCtx.state !== "running") _homeCtx.resume().catch(() => {});
};

/**
 * Start looping home-screen music: the recorded theme, or its simple built-in version when the
 * recording can't be loaded in time. Carries on from where the page before this one left it.
 * Volume is controlled by alert volume via master gain. `onFirstSound` runs once the browser lets
 * it play, which can take a tap.
 */
export const startHomeScreenMusic = (
  themeUrl: string,
  onFirstSound: () => void = () => {},
): void => {
  stopHomeScreenMusic();
  if (_alertVolume === 0) return;
  const placeAtStart = findThemePlace()?.seconds ?? 0;
  _themeUrl = themeUrl;
  _onFirstSound = onFirstSound;
  // Until it plays, the place to carry on from stays the same.
  _themeSeconds = () => placeAtStart;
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
    // The download carries on, so the recording is there next time.
    const tooSlow = () =>
      new Promise<null>((resolve) => setTimeout(() => resolve(null), HOME_THEME_WAIT_MS));
    const startPlaying = async (): Promise<void> => {
      const theme = await Promise.race([loadHomeTheme(ctx, themeUrl), tooSlow()]).catch(() => null);
      // Muted, or gone to a game, while it was loading.
      if (_homeCtx !== ctx) return;
      if (theme) {
        // On the way back, the page being left notes its place only after this one is shown.
        const from = findThemePlace()?.seconds || placeAtStart;
        fadeIn(from > 0 ? HOME_THEME_CARRY_ON_FADE_SEC : HOME_THEME_FADE_IN_SEC);
        _themeSeconds = playHomeTheme(ctx, out, theme, from);
      } else {
        loopFrom(fadeIn(HOME_FADE_IN_SEC));
      }
    };

    // Single entry point for starting the music — called whenever the context reaches "running",
    // which also happens each time the app comes back into view.
    let started = false;
    const onContextRunning = (): void => {
      if (_homeCtx !== ctx || ctx.state !== "running" || started) return;
      if (document.hidden) {
        runWhileVisible();
        return;
      }
      started = true;
      onFirstSound();
      startPlaying().catch(() => {
        // Playing failed (e.g. context closed mid-start) — silently ignore.
      });
    };

    // onstatechange fires on every state transition. This is more reliable than relying on the
    // resume() promise — Chrome can resolve resume() while the context is still suspended if
    // there is no user gesture yet. The listeners stay until the music stops, so a tap that
    // fails to start it can be followed by one that does.
    ctx.onstatechange = onContextRunning;
    document.addEventListener("visibilitychange", runWhileVisible);
    window.addEventListener("pagehide", leavePlace);
    window.addEventListener("pageshow", carryOnAfterReturn);
    for (const gesture of GESTURES) document.addEventListener(gesture, runWhileVisible);

    // Where autoplay is allowed the context runs already, or will after this.
    if (!document.hidden) ctx.resume().catch(() => {});
    onContextRunning();
  } catch {
    // AudioContext unavailable — silently ignore
  }
};

/** Stop and tear down the home-screen music with a short fade-out. */
export const stopHomeScreenMusic = (): void => {
  document.removeEventListener("visibilitychange", runWhileVisible);
  window.removeEventListener("pagehide", leavePlace);
  window.removeEventListener("pageshow", carryOnAfterReturn);
  for (const gesture of GESTURES) document.removeEventListener(gesture, runWhileVisible);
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
