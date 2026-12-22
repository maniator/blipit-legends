import type { ClipName } from "@feat/broadcast/audio/clips";
import { createStadiumAudio } from "@feat/broadcast/audio/stadiumAudio";
import { excitementOf } from "@feat/broadcast/components/BroadcastStage/excitement";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { appLog } from "@shared/utils/logger";

import type { ClassicPace } from "./classicCues";
import { classicCues } from "./classicCues";

/**
 * The only recordings the Classic view fetches, about 0.65 MB, and only once the crowd is turned
 * on. The organ needs none.
 */
export const CLASSIC_CLIPS: readonly ClipName[] = [
  "bed_low",
  "bed_high",
  "cheer_1",
  "cheer_2",
  "roar_1",
  "applause_2",
  "groan_1",
  "gasp_1",
  "clap_1",
  "clap_2",
  "clap_3",
];

export interface ClassicSound {
  unlock(): void;
  setVolumes(volumes: { crowd: number; music: number }): void;
  setPaused(paused: boolean): void;
  /** Crowd and organ step back while the announcer talks. */
  setTalking(talking: boolean): void;
  /** What everybody can see on the board. */
  setScene(state: State): void;
  play(event: PlayEvent, pace: ClassicPace): void;
  /** The manager has something to decide, so the organist stops. */
  hush(): void;
  dispose(): void;
}

const HUSH_SECONDS = 0.8;

export const createClassicSound = (options: { identity: string; game: string }): ClassicSound => {
  const audio = createStadiumAudio({ ...options, clips: CLASSIC_CLIPS });
  audio.setListener(null);
  // Nobody announces, throws or hits anything one could hear: that is what 3D is for.
  audio.setVolume("effects", 0);
  audio.setVolume("pa", 0);
  let holdsUntil = 0;
  return {
    unlock: () => {
      audio.unlock().catch((error) => appLog.warn("Stadium sound could not start:", error));
    },
    setVolumes: ({ crowd, music }) => {
      audio.setVolume("crowd", crowd);
      audio.setVolume("music", music);
    },
    setPaused: audio.setPaused,
    setTalking: audio.setDucked,
    setScene: (state) => audio.setExcitement(excitementOf(state)),
    play: (event, pace) => {
      const { crowd, organ } = classicCues(event, pace);
      if (crowd) audio.playCrowd(crowd.reaction, crowd.intensity, crowd.favors);
      if (!organ || (performance.now() < holdsUntil && !organ.holds)) return;
      const seconds = audio.playOrgan(organ.piece, { maxDuration: organ.maxDuration });
      holdsUntil = organ.holds ? performance.now() + seconds * 1000 : 0;
    },
    hush: () => {
      holdsUntil = 0;
      audio.fadeOrgan(HUSH_SECONDS);
    },
    dispose: audio.dispose,
  };
};
