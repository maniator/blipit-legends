/** Pre-rendered voices, listed so the service worker and the loader agree. */
export const CLIP_NAMES = [
  "bed_low",
  "bed_high",
  "cheer_1",
  "cheer_2",
  "cheer_3",
  "roar_1",
  "roar_2",
  "applause_1",
  "applause_2",
  "groan_1",
  "groan_2",
  "gasp_1",
  "gasp_2",
  "boo_1",
  "boo_2",
  "anticipate_1",
  "clap_1",
  "clap_2",
  "clap_3",
  "clap_4",
  "clap_5",
  "clap_6",
  "shout_hey",
  "shout_charge",
  "singalong",
  "dugout",
  "vendor_1",
  "vendor_2",
  "vendor_3",
  "vendor_4",
  "fan_1",
  "fan_2",
  "fan_3",
  "fan_4",
  "fan_5",
  "fan_6",
  "fan_7",
  "fan_8",
  "scatter_1",
  "scatter_2",
  "whistle_1",
  "whistle_2",
  "ump_ball_1",
  "ump_ball_2",
  "ump_ball_3",
  "ump_strike_1",
  "ump_strike_2",
  "ump_strike_3",
  "ump_strikeout_1",
  "ump_strikeout_2",
  "ump_foul_1",
  "ump_foul_2",
  "ump_out_1",
  "ump_out_2",
  "ump_out_3",
  "ump_safe_1",
  "ump_safe_2",
  "ump_safe_3",
  "ump_play_ball_1",
  "call_outfield_got",
  "call_outfield_mine",
  "call_outfield_yours",
  "call_infield_got",
  "call_infield_mine",
  "call_infield_yours",
  "call_short_got",
  "call_short_mine",
  "call_short_yours",
  "call_short_going",
  "call_catcher_got",
  "call_catcher_one",
  "call_catcher_two",
  "pa_pregame",
  "pa_stretch",
  "pa_pitching_change",
  "pa_postgame",
  "tv_break",
  "walkup_rock",
  "walkup_hiphop",
  "walkup_salsa",
  "walkup_blues",
] as const;
export type ClipName = (typeof CLIP_NAMES)[number];

export type FetchClip = (name: ClipName) => Promise<ArrayBuffer>;

export const fetchClip: FetchClip = async (name) => {
  const response = await fetch(`${import.meta.env.BASE_URL}broadcast/audio/${name}.mp3`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.arrayBuffer();
};

export interface ClipLibrary {
  /** Undefined until it has arrived, or for good if it could not be loaded. */
  get(name: ClipName): AudioBuffer | undefined;
  load(names: readonly ClipName[]): Promise<void>;
}

/** Clips arrive in the background; anything missing is simply not heard. */
export const createClipLibrary = (ctx: BaseAudioContext, fetcher: FetchClip): ClipLibrary => {
  const ready = new Map<ClipName, AudioBuffer>();
  const pending = new Map<ClipName, Promise<void>>();
  const load = (name: ClipName): Promise<void> => {
    const started = pending.get(name);
    if (started) return started;
    const work = fetcher(name)
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => void ready.set(name, buffer))
      // Forget the failure, so a later unlock can try again once the network is back.
      .catch(() => void pending.delete(name));
    pending.set(name, work);
    return work;
  };
  return {
    get: (name) => ready.get(name),
    load: (names) => Promise.all(names.map(load)).then(() => undefined),
  };
};
