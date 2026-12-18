import type { Sound } from "./types";

const SOUND_ROOT = import.meta.env.BASE_URL + "broadcast/audio/v1/";

/** An optional, versioned asset is fetched/decoded at most once in a viewer session.
 * Missing/corrupt audio must never block a pitch or a graphics frame. */
export class SoundBank {
  private assets = new Map<Sound, AudioBuffer>();
  private requested = new Set<Sound>();
  private abort = new AbortController();

  constructor(private context: AudioContext) {}

  get(sound: Sound): AudioBuffer | undefined {
    return this.assets.get(sound);
  }

  load(sound: Sound, onReady: () => void): void {
    if (this.abort.signal.aborted || this.requested.has(sound)) return;
    this.requested.add(sound);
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
      .catch(() => {});
  }

  dispose() {
    this.abort.abort();
    this.assets.clear();
    this.requested.clear();
  }
}
