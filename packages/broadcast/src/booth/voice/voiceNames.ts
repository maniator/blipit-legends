/** The voices the announcers are blended from. */
export type VoiceName = "am_fenrir" | "am_michael" | "am_eric";
export const VOICE_NAMES: readonly VoiceName[] = ["am_fenrir", "am_michael", "am_eric"];

export const voiceFile = (name: VoiceName): string => `${name}.bin`;
