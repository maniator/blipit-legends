import { runningSteps } from "./footsteps";
import type { Sound } from "./types";

const SOUND_ROOT = import.meta.env.BASE_URL + "broadcast/audio/v1/";

/** Keep the intake of breath from the close crowd mic, fading out
 * before an individual spectator starts speaking in the recording. */
function intake(context: AudioContext, recording: AudioBuffer) {
  if (!recording.numberOfChannels || recording.duration <= 0.76) return recording;
  const length = Math.round(0.76 * recording.sampleRate);
  const fade = Math.round(0.24 * recording.sampleRate);
  const clip = context.createBuffer(recording.numberOfChannels, length, recording.sampleRate);
  for (let c = 0; c < recording.numberOfChannels; c++) {
    const samples = clip.getChannelData(c);
    samples.set(recording.getChannelData(c).subarray(0, length));
    for (let i = 0; i < fade; i++) samples[length - 1 - i] *= i / fade;
  }
  return clip;
}

/** Each sound gets one initial request and one reconnect retry for an offline miss.
 * Missing/corrupt audio must never block a pitch or a graphics frame. */
export class SoundBank {
  private assets = new Map<Sound, AudioBuffer>();
  private steps: AudioBuffer[] = [];
  private requests = new Map<Sound, "requested" | "offline-miss">();
  private abort = new AbortController();

  constructor(
    private context: AudioContext,
    private sync: () => void,
  ) {}

  get(sound: Sound, stride = 0): AudioBuffer | undefined {
    if (sound === "run" && this.steps.length) return this.steps[stride % this.steps.length];
    return this.assets.get(sound);
  }

  load(sound: Sound, onReady: () => void): void {
    const offline = navigator.onLine === false;
    const previous = this.requests.get(sound);
    if (this.abort.signal.aborted || previous === "requested" || (previous && offline)) return;
    this.requests.set(sound, "requested");
    void fetch(`${SOUND_ROOT}${sound}.mp3`, { signal: this.abort.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Broadcast audio unavailable");
        return response.arrayBuffer();
      })
      .then((data) => {
        if (this.abort.signal.aborted) return;
        return this.context.decodeAudioData(data);
      })
      .then((buffer) => {
        if (!buffer || this.abort.signal.aborted) return;
        if (sound === "run") this.steps = runningSteps(this.context, buffer);
        else this.assets.set(sound, sound === "gasp" ? intake(this.context, buffer) : buffer);
        onReady();
      })
      .catch(() => {
        if (previous || this.abort.signal.aborted || this.assets.has(sound)) return;
        if (!offline && navigator.onLine !== false) return;
        this.requests.set(sound, "offline-miss");
        // A service worker miss can reject just after the online event. Let
        // the mixer recheck mute, pause and visibility before retrying.
        if (navigator.onLine !== false) this.sync();
      });
  }

  dispose() {
    this.abort.abort();
    this.assets.clear();
    this.steps = [];
    this.requests.clear();
  }
}
