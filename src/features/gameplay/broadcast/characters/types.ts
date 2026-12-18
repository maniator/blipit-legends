import type { Object3D } from "three";

export type CharacterRole = "pitcher" | "batter" | "catcher" | "fielder" | "runner" | "umpire";
export type AnimationName =
  | "idle"
  | "pitch"
  | "swing"
  | "take"
  | "run"
  | "slide"
  | "field"
  | "catch"
  | "throw"
  | "celebrate"
  | "walk"
  | "call"
  | "lead"
  | "block"
  | "tag"
  | "dive"
  | "jump"
  | "check"
  | "receive"
  | "prepare";

export interface CharacterOptions {
  /** Visual seed; actor ownership and simulation identity live outside the factory. */
  id: string;
  /** Legacy base occupancy has no known player identity or jersey number. */
  anonymous?: boolean;
  name: string;
  number: number;
  color: string;
  role: CharacterRole;
  handedness?: "R" | "L";
}

export interface CharacterActor {
  group: Object3D;
  setAnimation(animation: AnimationName, progress: number): void;
  dispose(): void;
}

export interface CharacterFactory {
  createCharacter(options: CharacterOptions): CharacterActor;
  dispose(): void;
}
