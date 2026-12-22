/** The rotary speaker and gentle overdrive every note passes through. */
export interface Cabinet {
  input: AudioNode;
  output: AudioNode;
  dispose(): void;
}

const HORN_HZ = 6.4;
const DRUM_HZ = 5.6;
const CROSSOVER_HZ = 800;

const softClip = (): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 512 - 1) * 1.4;
    curve[i] = Math.tanh(x) / 1.4;
  }
  return curve;
};

interface RotorOptions {
  hz: number;
  /** Seconds of Doppler swing. */
  swing: number;
  tremolo: number;
  spread: number;
}

/** One spinning baffle: Doppler, tremolo and panning from the same rotation. */
const createRotor = (ctx: BaseAudioContext, options: RotorOptions) => {
  const { hz, swing, tremolo, spread } = options;
  const rotation = ctx.createOscillator();
  rotation.frequency.value = hz;
  const quarterTurn = ctx.createDelay(0.1);
  quarterTurn.delayTime.value = 1 / hz / 4;
  rotation.connect(quarterTurn);

  const input = ctx.createDelay(0.05);
  input.delayTime.value = 0.005;
  const doppler = ctx.createGain();
  doppler.gain.value = swing;
  rotation.connect(doppler).connect(input.delayTime);

  const level = ctx.createGain();
  level.gain.value = 1 - tremolo / 2;
  const depth = ctx.createGain();
  depth.gain.value = tremolo / 2;
  quarterTurn.connect(depth).connect(level.gain);

  const pan = ctx.createStereoPanner();
  const width = ctx.createGain();
  width.gain.value = spread;
  rotation.connect(width).connect(pan.pan);

  input.connect(level).connect(pan);
  rotation.start();
  return { input, output: pan, stop: () => rotation.stop() };
};

export const createCabinet = (ctx: BaseAudioContext, rotary: number): Cabinet => {
  const drive = ctx.createWaveShaper();
  drive.curve = softClip();
  const horn = createRotor(ctx, {
    hz: HORN_HZ,
    swing: 0.00022 * rotary,
    tremolo: 0.3 * rotary,
    spread: 0.45 * rotary,
  });
  const drum = createRotor(ctx, {
    hz: DRUM_HZ,
    swing: 0.0001 * rotary,
    tremolo: 0.18 * rotary,
    spread: 0.15 * rotary,
  });
  const high = ctx.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = CROSSOVER_HZ;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = CROSSOVER_HZ;
  const output = ctx.createGain();
  drive.connect(high).connect(horn.input);
  drive.connect(low).connect(drum.input);
  horn.output.connect(output);
  drum.output.connect(output);
  return {
    input: drive,
    output,
    dispose: () => {
      horn.stop();
      drum.stop();
      output.disconnect();
    },
  };
};
