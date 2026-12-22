export let _alertVolume = 1.0;

/**
 * INTERNAL: set/cleared only by homeMusic.ts so setAlertVolume can update it live without a
 * circular dependency. Do not use from other modules.
 */
let _homeMasterGain: GainNode | null = null;
export const _setHomeMasterGain = (g: GainNode | null): void => {
  _homeMasterGain = g;
};

export const setAlertVolume = (v: number): void => {
  _alertVolume = Math.max(0, Math.min(1, v));
  // Keep the home-screen music master gain in sync so volume changes apply immediately,
  // canceling any in-progress automation (e.g. fade-in ramp) so the new value takes effect.
  if (_homeMasterGain) {
    try {
      const gainParam = _homeMasterGain.gain;
      const now = _homeMasterGain.context?.currentTime ?? 0;
      if (typeof gainParam.cancelAndHoldAtTime === "function") {
        gainParam.cancelAndHoldAtTime(now);
      } else {
        gainParam.cancelScheduledValues(now);
      }
      gainParam.setValueAtTime(_alertVolume, now);
    } catch {
      // AudioParam may throw if the AudioContext is closed or partially implemented — ignore.
    }
  }
};

export const getAlertVolume = (): number => _alertVolume;

/** Play a short two-note chime to alert the manager. Skips when alert volume is 0. */
export const playDecisionChime = (): void => {
  if (_alertVolume === 0) return;
  try {
    const AudioCtxConstructor: typeof AudioContext =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxConstructor) return;
    const ctx = new AudioCtxConstructor();

    const playNote = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.2 * _alertVolume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.start(start);
      osc.stop(start + dur);
    };

    // Two ascending notes: E5 → A5
    playNote(659, ctx.currentTime, 0.22);
    playNote(880, ctx.currentTime + 0.13, 0.35);
  } catch {
    // AudioContext unavailable — silently ignore
  }
};

// Shared helper used by the fanfares below.
const makeFanfareNote = (
  ctx: AudioContext,
  type: OscillatorType,
  freq: number,
  start: number,
  dur: number,
  volume = 0.28,
): void => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume * _alertVolume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.start(start);
  osc.stop(start + dur + 0.02);
};

let tune: AudioContext | null = null;

/** Cuts off the fanfare or the seventh-inning tune. */
export const stopTune = (): void => {
  void tune?.close().catch(() => {});
  tune = null;
};

/** Triumphant rising fanfare for the end of a game. Respects alert volume. */
export const playVictoryFanfare = (): void => {
  if (_alertVolume === 0) return;
  try {
    const Ctx: typeof AudioContext =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    stopTune();
    const ctx = new Ctx();
    tune = ctx;
    const t = ctx.currentTime;
    const n = (f: number, s: number, d: number) => makeFanfareNote(ctx, "square", f, t + s, d);

    n(261.63, 0.0, 0.12); // C4
    n(329.63, 0.13, 0.12); // E4
    n(392.0, 0.26, 0.12); // G4
    n(523.25, 0.39, 0.45); // C5  (held)
    n(659.25, 0.6, 0.09); // E5
    n(783.99, 0.7, 0.09); // G5
    n(1046.5, 0.8, 0.55); // C6  (high finish)
  } catch {}
};

/** Beats a second in the song, a brisk waltz. */
const BALL_GAME_PACE = 156 / 60;
/** The first eight bars of the 1908 chorus, three beats to a bar: [MIDI note, beats]. */
const BALL_GAME: ReadonlyArray<readonly [number, number]> = [
  [60, 2], // Take
  [72, 1], // me
  [69, 1], // out
  [67, 1], // to
  [64, 1], // the
  [67, 3], // ball
  [62, 3], // game
  [60, 2], // Take
  [72, 1], // me
  [69, 1], // out
  [67, 1], // with
  [64, 1], // the
  [67, 6], // crowd
];

/** Plays the opening bars of "Take Me Out to the Ball Game" for the 7th-inning stretch.
 *  Skips when alert volume is 0. */
export const play7thInningStretch = (): void => {
  if (_alertVolume === 0) return;
  try {
    const Ctx: typeof AudioContext =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    stopTune();
    const ctx = new Ctx();
    tune = ctx;
    const t = ctx.currentTime;
    let beat = 0;
    for (const [midi, beats] of BALL_GAME) {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      const start = t + beat / BALL_GAME_PACE;
      makeFanfareNote(ctx, "sine", hz, start, beats / BALL_GAME_PACE, 0.22);
      beat += beats;
    }
  } catch {}
};
