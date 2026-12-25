/**
 * A drawbar organ tone as harmonics of a note one octave below the key played, which makes the
 * 16' and 5⅓' stops whole-numbered: 16', 5⅓', 8', 4', 2⅔', 2', 1⅗', 1⅓', 1'.
 */
const HARMONICS = [1, 3, 2, 4, 6, 8, 10, 12, 16];

/** Each drawbar step is 3 dB; 0 is off. */
const level = (digit: number): number => (digit === 0 ? 0 : 10 ** ((digit - 8) * 0.15));

export const drawbarHarmonics = (registration: string): Float32Array<ArrayBuffer> => {
  const partials = new Float32Array(HARMONICS[HARMONICS.length - 1] + 1);
  [...registration].forEach((digit, i) => {
    partials[HARMONICS[i]] = level(Number(digit));
  });
  const power = Math.hypot(...partials) || 1;
  return partials.map((value) => value / power) as Float32Array<ArrayBuffer>;
};

/** Fundamental to give the oscillator for a key. */
export const toneFrequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12 - 1);

export const createDrawbarWave = (ctx: BaseAudioContext, registration: string): PeriodicWave => {
  const imag = drawbarHarmonics(registration);
  return ctx.createPeriodicWave(new Float32Array(imag.length), imag, {
    disableNormalization: true,
  });
};
