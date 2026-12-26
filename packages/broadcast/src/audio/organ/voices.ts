import type { Registration } from "./identity";
import type { PlayedNote } from "./perform";
import type { OrganPart } from "./score";
import { createDrawbarWave, toneFrequency } from "./tone";

const PART_LEVEL: Record<OrganPart, number> = { lead: 0.2, chord: 0.055, bass: 0.17 };
const ATTACK = 0.006;
const RELEASE = 0.03;
/** Seconds a note may be late and still be worth playing. */
const MISSED = 0.05;
const KEY_CLICK_SECONDS = 0.012;

export interface OrganVoices {
  /** Schedule one note; `origin` is the context time of the performance's start. */
  play(note: PlayedNote, origin: number, destination: AudioNode): void;
}

const createClick = (ctx: BaseAudioContext): AudioBuffer => {
  const length = Math.ceil(KEY_CLICK_SECONDS * ctx.sampleRate);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // A fixed burst of clashing partials: brighter than a tone, softer than noise.
  for (let i = 0; i < length; i++) {
    const t = i / ctx.sampleRate;
    const fade = (1 - i / length) ** 2;
    data[i] = fade * (Math.sin(t * 13800) + Math.sin(t * 21100) + Math.sin(t * 30700)) * 0.33;
  }
  return buffer;
};

export const createOrganVoices = (
  ctx: BaseAudioContext,
  registration: Registration,
): OrganVoices => {
  const waves: Record<OrganPart, PeriodicWave> = {
    lead: createDrawbarWave(ctx, registration.lead),
    chord: createDrawbarWave(ctx, registration.chord),
    bass: createDrawbarWave(ctx, registration.bass),
  };
  const click = createClick(ctx);

  const percussion = (note: PlayedNote, start: number, destination: AudioNode): void => {
    const strike = ctx.createOscillator();
    strike.frequency.value = toneFrequency(note.midi) * 4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(PART_LEVEL.lead * note.level * registration.percussion, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
    strike.connect(gain).connect(destination);
    strike.start(start);
    strike.stop(start + 0.26);
  };

  return {
    play: (note, origin, destination) => {
      // After a stall, missed notes are gone; playing them now would land them in one cluster.
      if (origin + note.at < ctx.currentTime - MISSED) return;
      const start = Math.max(origin + note.at, ctx.currentTime);
      // A sliver of air between keys keeps repeated notes distinct.
      const end = Math.max(start + 0.05, origin + note.at + note.length - 0.025);
      const level = PART_LEVEL[note.part] * note.level;
      const tone = ctx.createOscillator();
      tone.setPeriodicWave(waves[note.part]);
      tone.frequency.value = toneFrequency(note.midi);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + ATTACK);
      gain.gain.setValueAtTime(level, end);
      gain.gain.linearRampToValueAtTime(0, end + RELEASE);
      tone.connect(gain).connect(destination);
      tone.start(start);
      tone.stop(end + RELEASE + 0.01);
      if (note.part !== "lead") return;
      const keyClick = ctx.createBufferSource();
      keyClick.buffer = click;
      const clickGain = ctx.createGain();
      clickGain.gain.value = level * 0.12;
      keyClick.connect(clickGain).connect(destination);
      keyClick.start(start);
      if (registration.percussion > 0) percussion(note, start, destination);
    },
  };
};
