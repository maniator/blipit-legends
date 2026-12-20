import { clamp, type CueOptions, type MixVolumes } from "./types";

/** Shared with the local audition script to preserve the in-game balance. */
export const MUSIC_GAIN = 0.16;
export const REACTION_GAIN = 0.25;

export interface Source {
  node: AudioBufferSourceNode;
  nodes: AudioNode[];
  trim?: GainNode;
  ended: boolean;
}

interface PlayOptions extends CueOptions {
  gain: GainNode;
  loop?: boolean;
  offset?: number;
  attack?: number;
  when?: number;
}

export interface AudioGraph {
  context: AudioContext;
  crowdGain: GainNode;
  ambienceGain: GainNode;
  effectsGain: GainNode;
  reactionGain: GainNode;
  musicGain: GainNode;
  answerGain: GainNode;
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
    // The audience answering the organ shares the crowd slider but has
    // a different speech envelope from ordinary cheers and groans.
    const answerGain = context.createGain();
    const master = context.createGain();
    master.gain.value = 0.86;
    master.connect(context.destination);
    for (const gain of [
      crowdGain,
      ambienceGain,
      effectsGain,
      reactionGain,
      musicGain,
      answerGain,
    ]) {
      gain.gain.value = 0;
      gain.connect(master);
    }
    return { context, crowdGain, ambienceGain, effectsGain, reactionGain, musicGain, answerGain };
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
  celebrating: boolean;
}

export function updateMix(
  graph: AudioGraph,
  volumes: MixVolumes,
  { speech, fieldCall, celebrating }: MixActivity,
) {
  const time = graph.context.currentTime;
  // A small, slow envelope adds natural variation to the source crowd loop.
  const variation = 0.94 + 0.06 * Math.sin(time * 0.63) * Math.sin(time * 0.21);
  setGain(graph.crowdGain, volumes.crowd * 0.22 * variation * (speech ? 0.28 : 1), time);
  const underVoice = celebrating ? 0.78 : 0.35;
  setGain(graph.reactionGain, volumes.crowd * REACTION_GAIN * (speech ? underVoice : 1), time);
  setGain(graph.answerGain, volumes.crowd * REACTION_GAIN * (speech ? 0.86 : 1), time);
  setGain(graph.ambienceGain, volumes.ambience * 0.12 * (speech ? 0.25 : 1), time);
  setGain(graph.effectsGain, volumes.effects * 0.4 * (speech ? 0.45 : 1), time);
  setGain(graph.musicGain, volumes.music * MUSIC_GAIN * (speech || fieldCall ? 0.24 : 1), time);
}

function release(source: Source) {
  if (source.ended) return;
  source.ended = true;
  source.node.onended = null;
  for (const node of source.nodes) node.disconnect();
}

export function stop(source: Source | null, fadeAt?: number) {
  if (!source || source.ended) return;
  // A new camera cut or delivery can arrive before the last chord. Use
  // the audio clock and let onended release just this source after its tail.
  if (fadeAt !== undefined && source.trim) {
    source.trim.gain.setTargetAtTime(0, fadeAt, 0.014);
    source.node.stop(fadeAt + 0.07);
    return;
  }
  source.node.stop();
  release(source);
}

export function start(
  context: AudioContext,
  buffer: AudioBuffer,
  { gain, loop = false, pan, strength, offset = 0, attack, when }: PlayOptions,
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
  let trim: GainNode | undefined;
  if (strength !== undefined) {
    trim = context.createGain();
    trim.gain.value = attack ? 0 : clamp(strength);
    if (attack) trim.gain.setTargetAtTime(clamp(strength), when ?? context.currentTime, attack);
    tail.connect(trim);
    tail = trim;
    nodes.push(trim);
  }
  tail.connect(gain);
  const source: Source = { node, nodes, trim, ended: false };
  node.onended = () => release(source);
  node.start(when ?? 0, offset);
  return source;
}
