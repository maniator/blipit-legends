/** A clock-driven stand-in for Web Audio: records what was scheduled, makes no sound. */

export class FakeParam {
  events: { kind: string; value: number; at: number }[] = [];
  constructor(public value = 0) {}
  private add(kind: string, value: number, at: number): void {
    this.events.push({ kind, value, at });
  }
  setValueAtTime = (value: number, at: number) => this.add("set", value, at);
  linearRampToValueAtTime = (value: number, at: number) => this.add("linear", value, at);
  exponentialRampToValueAtTime = (value: number, at: number) => this.add("exp", value, at);
  setTargetAtTime = (value: number, at: number) => {
    this.value = value;
    this.add("target", value, at);
  };
  cancelScheduledValues = (at: number) => {
    this.events = this.events.filter((event) => event.at < at);
  };
}

const PARAMS = [
  "gain",
  "frequency",
  "Q",
  "pan",
  "delayTime",
  "offset",
  "playbackRate",
  "threshold",
  "knee",
  "ratio",
  "attack",
  "release",
  "positionX",
  "positionY",
  "positionZ",
];

export class FakeNode {
  [key: string]: unknown;
  outputs = new Set<unknown>();
  startedAt: number | null = null;
  stopAt = Infinity;
  ended = false;
  onended: (() => void) | null = null;
  buffer: { duration: number; name?: string } | null = null;
  loop = false;
  constructor(
    readonly kind: string,
    private readonly ctx: FakeAudioContext,
  ) {
    PARAMS.forEach((name) => (this[name] = new FakeParam(name === "gain" ? 1 : 0)));
  }
  connect(target: unknown): unknown {
    this.outputs.add(target);
    return target;
  }
  disconnect(): void {
    this.outputs.clear();
  }
  setPeriodicWave(): void {}
  start(at = 0): void {
    this.startedAt = Math.max(at, this.ctx.currentTime);
    if (this.buffer && !this.loop) this.stopAt = this.startedAt + this.buffer.duration;
  }
  stop(at = 0): void {
    this.stopAt = Math.min(this.stopAt, Math.max(at, this.ctx.currentTime));
  }
}

export class FakeAudioContext {
  static latest: FakeAudioContext | null = null;
  currentTime = 0;
  sampleRate = 8000;
  state = "suspended";
  destination = new FakeNode("destination", this);
  listener = Object.fromEntries(
    ["positionX", "positionY", "positionZ", "forwardX", "forwardY", "forwardZ"].map((name) => [
      name,
      new FakeParam(),
    ]),
  );
  nodes: FakeNode[] = [];

  constructor() {
    FakeAudioContext.latest = this;
  }
  private make(kind: string): FakeNode {
    const node = new FakeNode(kind, this);
    this.nodes.push(node);
    return node;
  }
  createGain = () => this.make("gain");
  createOscillator = () => this.make("oscillator");
  createBufferSource = () => this.make("source");
  createConstantSource = () => this.make("constant");
  createBiquadFilter = () => this.make("filter");
  createWaveShaper = () => this.make("shaper");
  createConvolver = () => this.make("convolver");
  createDelay = () => this.make("delay");
  createStereoPanner = () => this.make("stereo");
  createPanner = () => this.make("panner");
  createDynamicsCompressor = () => this.make("compressor");
  createPeriodicWave = () => ({});
  createBuffer = (channels: number, length: number, rate: number) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { duration: length / rate, getChannelData: (i: number) => data[i] };
  };
  decodeAudioData = ({ name }: { name: string }) =>
    Promise.resolve({ duration: name === "tv_break" ? 7.4 : name.startsWith("pa_") ? 4 : 2, name });
  resume = () => {
    this.state = "running";
    return Promise.resolve();
  };
  suspend = () => {
    this.state = "suspended";
    return Promise.resolve();
  };
  close = () => {
    this.state = "closed";
    return Promise.resolve();
  };

  /** Moves the clock and delivers `ended` in order, as the browser would. */
  advance(seconds: number): void {
    const until = this.currentTime + seconds;
    for (;;) {
      const due = this.nodes
        .filter((node) => node.startedAt !== null && !node.ended && node.stopAt <= until)
        .sort((a, b) => a.stopAt - b.stopAt)[0];
      if (!due) break;
      this.currentTime = Math.max(this.currentTime, due.stopAt);
      due.ended = true;
      due.onended?.();
    }
    this.currentTime = until;
  }

  /** Clips started and not yet finished or stopped, by name. */
  sounding(): string[] {
    return this.nodes
      .filter(
        (node) => node.startedAt !== null && node.stopAt > this.currentTime && node.buffer?.name,
      )
      .map((node) => node.buffer!.name!);
  }
  /** Organ keys scheduled to begin within a window. */
  keysBetween(from: number, to: number): number {
    return this.nodes.filter(
      (node) =>
        node.kind === "oscillator" &&
        node.stopAt < Infinity &&
        node.startedAt! >= from &&
        node.startedAt! < to,
    ).length;
  }
}
