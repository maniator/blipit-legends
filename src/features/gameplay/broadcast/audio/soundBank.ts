import type { Sound } from "./types";

const SOUND_ROOT = import.meta.env.BASE_URL + "broadcast/audio/v1/";

/** Each sound gets one initial request and one reconnect retry for an offline miss.
 * Missing/corrupt audio must never block a pitch or a graphics frame. */
export class SoundBank {
  private assets = new Map<Sound, AudioBuffer>();
  private requests = new Map<Sound, "requested" | "offline-miss">();
  private abort = new AbortController();

  constructor(
    private context: AudioContext,
    private sync: () => void,
  ) {}

  get(sound: Sound): AudioBuffer | undefined {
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
        this.assets.set(sound, buffer);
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
    this.requests.clear();
  }
}
