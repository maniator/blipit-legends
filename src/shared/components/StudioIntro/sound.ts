import soundUrl from "./big-chew.mp3";

/** Seconds the sound may be off from the picture before it is put right. */
const OUT_OF_STEP = 0.12;
/** On a device too slow to stay in step, silence is better than a stutter. */
const MOST_STARTS = 4;
const FADE_OUT = 0.2;

/** The music volume from the game's own controls (`useVolumeControls`), from 0 to 1. */
const readVolume = (): number => {
  try {
    const volume: unknown = JSON.parse(localStorage.getItem("alertVolume") ?? "1");
    return typeof volume === "number" && volume >= 0 && volume <= 1 ? volume : 1;
  } catch {
    return 1;
  }
};

export interface IntroSound {
  /** Called with every picture: plays from there, or gets back in step after a hold-up. */
  follow: (seconds: number) => void;
  pause: () => void;
  stop: () => void;
}

const SILENCE: IntroSound = { follow: () => {}, pause: () => {}, stop: () => {} };

/**
 * The intro's sound, where the browser allows it without a tap: Chrome does for an installed app,
 * or on a computer where someone often plays sound on this site. Elsewhere the intro stays silent,
 * and nothing is downloaded. It never holds up the picture.
 */
export const createIntroSound = (): IntroSound => {
  const volume = readVolume();
  if (volume === 0 || typeof AudioContext === "undefined") return SILENCE;
  try {
    const context = new AudioContext();
    const level = context.createGain();
    level.gain.value = volume;
    level.connect(context.destination);

    let recording: AudioBuffer | null = null;
    let playing: AudioBufferSourceNode | null = null;
    /** The context's time at which the recording's start would have been. */
    let startedAt = 0;
    let asked = false;
    let stopped = false;
    let starts = 0;

    const load = async () => {
      const response = await fetch(soundUrl);
      if (!response.ok) return;
      recording = await context.decodeAudioData(await response.arrayBuffer());
    };
    const silence = () => {
      playing?.stop();
      playing = null;
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      level.gain.setValueAtTime(volume, context.currentTime);
      level.gain.linearRampToValueAtTime(0, context.currentTime + FADE_OUT);
      window.setTimeout(() => void context.close().catch(() => {}), FADE_OUT * 1000 + 50);
    };
    const startFrom = (seconds: number) => {
      silence();
      playing = context.createBufferSource();
      playing.buffer = recording;
      playing.connect(level);
      playing.start(0, seconds);
      startedAt = context.currentTime - seconds;
    };
    context.resume().catch(() => {});

    return {
      follow: (seconds) => {
        if (stopped || document.hidden || context.state !== "running") return;
        if (!asked) {
          asked = true;
          load().catch(() => {});
        }
        if (!recording || seconds >= recording.duration) return;
        if (playing && Math.abs(context.currentTime - startedAt - seconds) < OUT_OF_STEP) return;
        if (starts === MOST_STARTS) {
          stop();
          return;
        }
        starts += 1;
        try {
          startFrom(seconds);
        } catch {
          stop();
        }
      },
      pause: () => {
        silence();
        // Coming back is no sign of a slow device.
        starts = 0;
      },
      stop,
    };
  } catch {
    return SILENCE;
  }
};
