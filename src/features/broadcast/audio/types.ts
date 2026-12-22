import type { Vec3 } from "@feat/broadcast/field/geometry";
import type {
  ActorRole,
  CrowdReaction,
  OrganPiece,
  PlayerCall,
  SoundId,
  UmpireCall,
} from "@feat/broadcast/timeline/types";

import type { ClipName } from "./clips";

export type AudioChannel = "booth" | "crowd" | "effects" | "music" | "pa";

/** What the stands need to clap and sing along. Its clock stops while the broadcast is paused. */
export interface CrowdMusic {
  /** Seconds from now until the music starts, after any announcement. */
  startsIn: number;
  /** When hands come together, in seconds from the start of the music. */
  claps: readonly number[];
  /** How long the music lasts. */
  seconds: number;
  /** The crowd sings this one. */
  sung: boolean;
}

/** Shared by Classic and 3D. Every method is safe to call before audio is unlocked. */
export interface StadiumAudio {
  /** Resume the AudioContext from a user gesture. */
  unlock(): Promise<void>;
  /** 0–1. A channel at 0 schedules nothing. */
  setVolume(channel: AudioChannel, volume: number): void;
  /** Freeze or resume everything, including tails, with a short fade. */
  setPaused(paused: boolean): void;
  /** Stop scheduled and sounding one-shots: skip, replay seek, view change. */
  flush(): void;
  /** Listener follows the camera in 3D; null = plain stereo for Classic. */
  setListener(pose: { position: Vec3; forward: Vec3 } | null): void;
  /**
   * On TV or radio, field microphones bring the action close and the broadcast's own music opens
   * a break. Off it, the listener sits in the park: the farther the seat, the quieter, duller and
   * later the field sounds, with the crowd all round.
   */
  setOnAir(onAir: boolean): void;
  /** Baseline crowd energy 0–1 from the game situation. */
  setExcitement(level: number): void;
  playSound(sound: SoundId, at: Vec3 | null, gain: number): void;
  playUmpire(call: UmpireCall): void;
  /** A fielder shouting to the others. Nothing is heard if they have no recording of it. */
  playPlayer(call: PlayerCall, by: ActorRole, at: Vec3): void;
  playCrowd(reaction: CrowdReaction, intensity: number, favors: 0 | 1 | null): void;
  /**
   * Returns the seconds the piece will last; it fades out by `maxDuration`. When a home hitter
   * walks up, named by place in the order, their own song plays instead if all of it fits.
   */
  playOrgan(piece: OrganPiece, options: { maxDuration: number; walkUp?: number | null }): number;
  /** Fade whatever the organ is playing, e.g. as the pitcher comes set. */
  fadeOrgan(seconds: number): void;
  /**
   * Hears about each tune as it is scheduled, even while the crowd is muted, and null when one is
   * faded or stopped. A tune that plays to its end sends nothing more. Returns the unsubscriber.
   */
  onMusic(listener: (music: CrowdMusic | null) => void): () => void;
  /** The same step back for a voice that can't be routed here, such as the browser's own. */
  setDucked(ducked: boolean): void;
  /** Node for synthesized speech; ducks crowd and music while it is sounding. */
  boothInput(): AudioNode | null;
  dispose(): void;
}

export type CreateStadiumAudio = (options: {
  /** Home ballpark identity: picks organ registration, keys and repertoire order. */
  identity: string;
  /** Stable text for this matchup, so one park's organist varies the program between games. */
  game?: string;
  /**
   * The only recordings to fetch, and only once the crowd is turned up. Whatever needs others is
   * left out: vendors, players, umpires and the stadium announcer. Everything, when omitted.
   */
  clips?: readonly ClipName[];
}) => StadiumAudio;
