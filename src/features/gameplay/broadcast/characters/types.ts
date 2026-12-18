import type { Object3D } from "three";

import type { AnimatedPlayer, HandTargets } from "../model/types";

export type { PlayerMotion as AnimationName, PlayerRole as CharacterRole } from "../model/types";
import type { PlayerMotion as AnimationName, PlayerRole as CharacterRole } from "../model/types";

export type Rotation = readonly [number, number, number];
export type BonePose = Record<string, Rotation>;

export interface CharacterOptions {
  /** Visual seed; actor ownership and simulation identity live outside the factory. */
  id: string;
  /** Legacy base occupancy has no known player identity or jersey number. */
  anonymous?: boolean;
  home?: boolean;
  name: string;
  number: number;
  color: string;
  role: CharacterRole;
  handedness?: "R" | "L";
}

export interface CharacterActor {
  group: Object3D;
  setAnimation(
    animation: AnimationName,
    progress: number,
    hands?: HandTargets,
    strideWeight?: number,
    defense?: AnimatedPlayer["defense"],
  ): void;
  ballPosition?(): [number, number, number] | undefined;
  dispose(): void;
}

export interface CharacterFactory {
  createCharacter(options: CharacterOptions): CharacterActor;
  dispose(): void;
}
