import { clamp, type CueOptions, type MixVolumes } from "./types";

export interface Source {
  node: AudioBufferSourceNode;
  nodes: AudioNode[];
  ended: boolean;
}

interface PlayOptions extends CueOptions {
  gain: GainNode;
  loop?: boolean;
  offset?: number;
}

export interface AudioGraph {
  context: AudioContext;
  crowdGain: GainNode;
  ambienceGain: GainNode;
  effectsGain: GainNode;
  reactionGain: GainNode;
  musicGain: GainNode;
}

export function openAudioGraph(): AudioGraph | null {
  let context: AudioContext | undefined;
  try {
    const Ctx =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    context = new Ctx();
    if (!context.createBufferSource || !context.decodeAudioData) {
      void context.close?.().catch(() => {});
      return null;
    }
    const crowdGain = context.createGain();
    const ambienceGain = context.createGain();
    const effectsGain = context.createGain();
    const reactionGain = context.createGain();
    const musicGain = context.createGain();
    for (const gain of [crowdGain, ambienceGain, effectsGain, reactionGain, musicGain]) {
      gain.gain.value = 0;
      gain.connect(context.destination);
    }
    return { context, crowdGain, ambienceGain, effectsGain, reactionGain, musicGain };
  } catch {
    if (context) void context.close().catch(() => {});
    return null;
  }
}

function setGain(node: GainNode, target: number, time: number) {
  // Avoid abrupt audible gain steps when the commentator starts and stops.
  node.gain.cancelScheduledValues(time);
  node.gain.setTargetAtTime(target, time, 0.09);
}

interface MixActivity {
  speech: boolean;
  fieldCall: boolean;
}

export function updateMix(
  graph: AudioGraph,
  volumes: MixVolumes,
  { speech, fieldCall }: MixActivity,
) {
  const time = graph.context.currentTime;
  // A small, slow envelope adds natural variation to the source crowd loop.
  const variation = 0.94 + 0.06 * Math.sin(time * 0.63) * Math.sin(time * 0.21);
  // Reserve headroom when the organ is enabled, even at full channel levels.
  const headroom = 1 - 0.14 * volumes.music;
  setGain(graph.crowdGain, headroom * volumes.crowd * 0.22 * variation * (speech ? 0.28 : 1), time);
  setGain(graph.reactionGain, headroom * volumes.crowd * 0.25 * (speech ? 0.35 : 1), time);
  setGain(graph.ambienceGain, headroom * volumes.ambience * 0.12 * (speech ? 0.25 : 1), time);
  setGain(graph.effectsGain, headroom * volumes.effects * 0.4 * (speech ? 0.45 : 1), time);
  setGain(graph.musicGain, volumes.music * 0.14 * (speech || fieldCall ? 0.24 : 1), time);
}

function release(source: Source) {
  if (source.ended) return;
  source.ended = true;
  source.node.onended = null;
  for (const node of source.nodes) node.disconnect();
}

export function stop(source: Source | null) {
  if (!source || source.ended) return;
  source.node.stop();
  release(source);
}

export function start(
  context: AudioContext,
  buffer: AudioBuffer,
  { gain, loop = false, pan, strength, offset = 0 }: PlayOptions,
): Source {
  const node = context.createBufferSource();
  const nodes: AudioNode[] = [node];
  node.buffer = buffer;
  node.loop = loop;
  let tail: AudioNode = node;
  if (
    pan !== undefined &&
    Number.isFinite(pan) &&
    typeof context.createStereoPanner === "function"
  ) {
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    tail.connect(panner);
    tail = panner;
    nodes.push(panner);
  }
  if (strength !== undefined) {
    const trim = context.createGain();
    trim.gain.value = clamp(strength);
    tail.connect(trim);
    tail = trim;
    nodes.push(trim);
  }
  tail.connect(gain);
  const source: Source = { node, nodes, ended: false };
  node.onended = () => release(source);
  node.start(0, offset);
  return source;
}
