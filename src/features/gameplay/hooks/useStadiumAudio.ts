import * as React from "react";

import {
  type BroadcastAudio,
  type BroadcastVolumes,
  createBroadcastAudio,
} from "@feat/gameplay/broadcast/audio";
import { crowdReaction, prePitchCue, umpireCue } from "@feat/gameplay/broadcast/audio/reaction";
import type { PlaybackState, ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import { SPEED_FAST, SPEED_SLOW } from "@feat/gameplay/components/GameControls/constants";
import { useSimulationEvent } from "@feat/gameplay/context/index";
import { isAnnouncementPlaying } from "@feat/gameplay/utils/announce";

interface StadiumSettings {
  volumes: BroadcastVolumes;
  mode: ViewMode;
  playback: PlaybackState;
}

/** One mixer per field, including while the 3D bundle loads or falls back.
 * Only Classic needs timers. The renderer samples its own visible contacts. */
export function useStadiumAudio({ volumes, mode, playback }: StadiumSettings) {
  const audio = React.useRef<BroadcastAudio | null>(null);
  const event = useSimulationEvent();
  const consumed = React.useRef(event?.sequence);
  const { speed, paused } = playback;
  const cleared = event === null;
  const muted = !volumes.ambience && !volumes.effects && !volumes.crowd;

  React.useLayoutEffect(() => {
    const instance = createBroadcastAudio({ isCommentaryPending: isAnnouncementPlaying });
    audio.current = instance;
    return () => {
      instance.dispose();
      audio.current = null;
    };
  }, []);

  React.useLayoutEffect(() => {
    audio.current?.clearCues();
  }, [mode, speed, cleared]);

  React.useLayoutEffect(() => {
    // The canvas owns the live/manual exception after mounting. Unmuting
    // mid-clip must not reinstate the paused state of the autoplay switch.
    if (mode === "broadcast") audio.current?.setPaused(paused || speed <= SPEED_FAST);
  }, [mode, paused, speed]);

  React.useLayoutEffect(() => {
    const mixer = audio.current;
    const fresh = event && event.sequence !== consumed.current;
    consumed.current = event?.sequence;
    if (!mixer || mode !== "classic") return;
    const play = fresh && !muted && !document.hidden && speed > SPEED_FAST;
    mixer.setPaused(speed <= SPEED_FAST || (paused && !play));
    if (!play || !event) return;
    const { outcome, before, after } = event;
    const { kind } = outcome;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cancel = () => {
      timers.forEach(clearTimeout);
      if (paused) mixer.setPaused(true);
    };
    const hide = () => {
      if (document.hidden) cancel();
    };
    const steal = kind === "steal" || kind === "caught-stealing";
    const pitch =
      kind !== "substitution" &&
      kind !== "shift" &&
      !steal &&
      !(kind === "walk" && outcome.intentional);
    // Classic hits leave the plate immediately. Other pitches reach the plate
    // at the 70% keyframe of the 900 ms animation, before the next pitch.
    const hit = ["single", "double", "triple", "home-run"].includes(kind);
    if (pitch) {
      const sound = "contact" in outcome || kind === "foul" ? "bat" : "glove";
      if (hit) mixer.cue(sound);
      else timers.push(setTimeout(() => mixer.cue(sound), Math.min(630, speed - 100)));
    }
    if (speed >= SPEED_SLOW) {
      const open = pitch && prePitchCue(before);
      const call = umpireCue(kind, "swung" in outcome ? outcome.swung : undefined);
      if (open) mixer.cue(open);
      if (call) timers.push(setTimeout(() => mixer.cue(call), speed - 180));
    }
    const reaction = crowdReaction({ kind, before, after });
    if (reaction) timers.push(setTimeout(() => mixer.cue(reaction), speed - 35));
    if (paused) timers.push(setTimeout(() => mixer.setPaused(true), speed + 1000));
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancel();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [event, mode, muted, paused, speed]);

  React.useLayoutEffect(() => {
    audio.current?.setVolumes(volumes);
  }, [volumes]);

  return audio;
}
