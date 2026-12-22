/** The rotary speaker and gentle overdrive every note passes through. */
export interface Cabinet {
  input: AudioNode;
  output: AudioNode;
  /** Throws the speed switch. Both rotors take a while to follow, the heavy one much longer. */
  spin(fast: boolean, at: number): void;
  /** Forgets switches that have not been thrown yet and lets the rotors slow down. */
  settle(): void;
  dispose(): void;
}

const HORN = { slow: 0.8, fast: 6.4, up: 0.35, down: 0.55 };
const DRUM = { slow: 0.66, fast: 5.6, up: 1.5, down: 1.2 };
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
  /** Turns per second, and the time constants in seconds of speeding up and slowing down. */
  speed: { slow: number; fast: number; up: number; down: number };
  /** Seconds of Doppler swing. */
  swing: number;
  tremolo: number;
  spread: number;
}

/** One spinning baffle: Doppler, tremolo and panning from the same rotation. */
const createRotor = (ctx: BaseAudioContext, options: RotorOptions) => {
  const { speed, swing, tremolo, spread } = options;
  const rotation = ctx.createOscillator();
  // The same turn seen from the side, a quarter behind at any speed.
  const quarterTurn = ctx.createOscillator();
  quarterTurn.setPeriodicWave(
    ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array(2), {
      disableNormalization: true,
    }),
  );
  const shafts = [rotation, quarterTurn];
  shafts.forEach(({ frequency }) => (frequency.value = speed.slow));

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
  shafts.forEach((shaft) => shaft.start());
  return {
    input,
    output: pan,
    spin: (fast: boolean, at: number): void =>
      shafts.forEach(({ frequency }) =>
        frequency.setTargetAtTime(fast ? speed.fast : speed.slow, at, fast ? speed.up : speed.down),
      ),
    settle: (): void =>
      shafts.forEach(({ frequency }) => {
        frequency.cancelScheduledValues(ctx.currentTime);
        frequency.setTargetAtTime(speed.slow, ctx.currentTime, speed.down);
      }),
    stop: () => shafts.forEach((shaft) => shaft.stop()),
  };
};

export const createCabinet = (ctx: BaseAudioContext, rotary: number): Cabinet => {
  const drive = ctx.createWaveShaper();
  drive.curve = softClip();
  const horn = createRotor(ctx, {
    speed: HORN,
    swing: 0.00022 * rotary,
    tremolo: 0.3 * rotary,
    spread: 0.45 * rotary,
  });
  const drum = createRotor(ctx, {
    speed: DRUM,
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
    spin: (fast, at) => [horn, drum].forEach((rotor) => rotor.spin(fast, at)),
    settle: () => [horn, drum].forEach((rotor) => rotor.settle()),
    dispose: () => {
      horn.stop();
      drum.stop();
      output.disconnect();
    },
  };
};
