import type { SolvedPose } from "@feat/broadcast/motion/types";
import type { Physique } from "@feat/broadcast/timeline/physique";
import type { CrowdReaction } from "@feat/broadcast/timeline/types";
import type { Camera, Object3D, Scene, WebGLRenderer } from "three";

/** Contracts between the scene runner, the character library and the ballpark. */

export type QualityLevel = "low" | "medium" | "high" | "ultra";
export type TimeOfDay = "day" | "sunset" | "night";

export interface TeamLook {
  /** Hex colors. Home wears white with `primary` trim; away wears road gray. */
  primary: string;
  secondary: string;
  home: boolean;
  /** Short text for the cap and chest. */
  abbreviation: string;
}

export interface CharacterSpec {
  /** Stable identity. Looks come from this, the body below and who the teammates are. */
  id: string;
  /** Only here while things are made ready; not worth fetching a face for. */
  passing?: boolean;
  kind: "player" | "umpire" | "coach";
  /** Size and build; an average athlete when left out. */
  physique?: Physique;
  look: TeamLook | null;
  jerseyName: string;
  jerseyNumber: string;
  head: "cap" | "helmet" | "mask";
  glove: "none" | "field" | "mitt";
  throws: "L" | "R";
  catcherGear: boolean;
}

export type Mood = "calm" | "focused" | "happy" | "annoyed" | "tired" | "shouting";

/** What a mouth is busy with, whatever the mood. */
export interface MouthHabit {
  chewing: "gum" | "seeds" | null;
  act: MouthAct | null;
}
export interface MouthAct {
  kind: "bubble" | "spit" | "shell" | "talk" | "laugh";
  /** Seconds into it. For `spit` and `shell` 0 is when it leaves the lips; before that is negative. */
  at: number;
  /** How long all of it takes; a bubble pops at the end. */
  seconds: number;
}

/** What someone's face should show right now. */
export interface FaceCue {
  mood: Mood;
  /** 0 barely … 1 fully. */
  intensity: number;
  /** World point the eyes follow, or null to look ahead. */
  lookAt: readonly [number, number, number] | null;
  habit?: MouthHabit;
  /** Presentation seconds, so that faces pause with the broadcast. */
  time: number;
}

export interface Character {
  /** Add to the scene; position and rotation.y are set by the scene runner. */
  object: Object3D;
  /** Uniform scale relative to the 1.83 m reference athlete. */
  scale: number;
  applyPose(pose: SolvedPose): void;
  /**
   * Show or hide the bat, held in the bottom hand along the pose's bat direction. `hand` is the
   * bottom hand; without it, the hand nearer the knob.
   */
  setBat(direction: readonly [number, number, number] | null, hand?: "l" | "r"): void;
  /** Moves the face. Call after `applyPose`; ignored unless the close-up model is showing. */
  setFace?(cue: FaceCue): void;
  /** Pick a level of detail for the distance from the camera in metres. */
  setDistance(metres: number): void;
  /** True once someone built with a borrowed face could be built again with their own. */
  outdated?(): boolean;
  dispose(): void;
}

export interface CharacterLibrary {
  create(spec: CharacterSpec): Character;
  /** Change caps, gloves and gear without rebuilding the body. */
  dispose(): void;
}

/** People are named by their stable `CharacterSpec` ids. */
export interface TeamRoster {
  everyone: readonly string[];
  /** Of those, the relievers, who are out of sight until they are called. */
  bullpen?: readonly string[];
  /** Needed for the first picture. */
  playing: readonly string[];
}

export type LoadCharacterLibrary = (options: {
  /** Lets teammates get different faces, and only the faces of this game be fetched. */
  rosters?: readonly TeamRoster[];
  quality: QualityLevel;
  baseUrl: string;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}) => Promise<CharacterLibrary>;

export interface ScoreboardFeed {
  away: string;
  home: string;
  score: readonly [number, number];
  inning: number;
  half: 0 | 1;
  balls: number;
  strikes: number;
  outs: number;
}

export interface Ballpark {
  /** Per frame. `time` is presentation seconds, so pausing the broadcast pauses the crowd. */
  update(time: number, dt: number, camera: Camera): void;
  /** Crowd response; `favors` decides which supporters celebrate and which deflate. */
  react(reaction: CrowdReaction, intensity: number, favors: 0 | 1 | null): void;
  setScoreboard(feed: ScoreboardFeed): void;
  setReducedMotion(reduced: boolean): void;
  dispose(): void;
}

export type CreateBallpark = (options: {
  scene: Scene;
  renderer: WebGLRenderer;
  quality: QualityLevel;
  timeOfDay: TimeOfDay;
  /** [away, home] */
  teams: readonly [TeamLook, TeamLook];
  /** Stable text; seeds signage and crowd variety without the game PRNG. */
  identity: string;
  baseUrl: string;
}) => Promise<Ballpark>;
