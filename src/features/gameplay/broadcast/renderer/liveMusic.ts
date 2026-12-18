import { afterPlay, type MusicCue, transitionMusic } from "../audio/musicCue";
import { broadcastElapsedAtProgress, fieldTransitionDuration } from "../model";
import { introductionKey } from "../model/pacing";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import type { PlaybackClock } from "./playback";
import { revealProgress } from "./replay";

/** Called only for a successfully drawn live frame. An inning change has
 * one continuous clock even while the camera moves from the field to fans. */
export function liveMusic(clock: PlaybackClock): MusicCue | undefined {
  if (!clock.current || !clock.animating) return;
  const { play, speed, snapshot } = clock.current;
  if (speed < BROADCAST_REALISTIC_PACE_MS) return;
  const park = snapshot.teams[1];
  const key = play?.eventKey ?? introductionKey(snapshot);
  const transition = clock.transition;
  if (transition) {
    const song = play ? afterPlay(play) : "opening";
    if (!song) return;
    const duration = fieldTransitionDuration(speed, transition) / 1000;
    return transitionMusic({ song, key, park, duration }, clock.transitionProgress);
  }
  if (!play || clock.progress >= 1 || clock.progress < revealProgress(play)) return;
  if (afterPlay(play) !== "tension") return;
  const elapsed =
    (broadcastElapsedAtProgress(speed, play, clock.progress) -
      broadcastElapsedAtProgress(speed, play, revealProgress(play))) /
      1000 -
    0.55;
  if (elapsed >= 0) return { key, park, song: "tension", elapsed };
}
