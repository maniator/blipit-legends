// The CC0 group recording has voices at both ends. Isolate three cleat
// impacts in the middle, then space them as a single runner accelerating.
const contacts = [
  [0.342, 0.516],
  [0.604, 0.715],
  [0.726, 0.88],
] as const;

const strides = [
  [0, 0.309, 0.575, 0.819, 1.05, 1.264, 1.479],
  [0, 0.274, 0.527, 0.761, 0.982, 1.196, 1.39, 1.599],
  [0, 0.329, 0.619, 0.874, 1.116, 1.35, 1.568],
] as const;

/** Render once at decode time. Keep the samples at their native pitch. */
export function runningSteps(context: BaseAudioContext, source: AudioBuffer) {
  if (!(source.duration >= 0.88)) return [];
  const rate = source.sampleRate;
  const input = source.getChannelData(0);
  const fade = Math.ceil(0.008 * rate);
  return strides.map((times, variant) => {
    const result = context.createBuffer(1, Math.ceil(1.8 * rate), rate);
    const samples = result.getChannelData(0);
    times.forEach((time, index) => {
      const [from, until] = contacts[(variant + index + (index >= 4 ? 1 : 0)) % contacts.length];
      const src = Math.round(from * rate);
      const dst = Math.round(time * rate);
      const length = Math.round(until * rate) - src;
      const gain = (index % 2 === 0 ? 0.76 : 0.6) * (1 - 0.04 * index);
      for (let i = 0; i < length; i++) {
        const envelope = Math.min(1, i / fade, (length - 1 - i) / fade);
        samples[dst + i] = input[src + i] * gain * envelope;
      }
    });
    return result;
  });
}
