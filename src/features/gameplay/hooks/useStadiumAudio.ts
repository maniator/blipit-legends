import * as React from "react";

import {
  type BroadcastAudio,
  type BroadcastVolumes,
  createBroadcastAudio,
} from "@feat/gameplay/broadcast/audio";
import { crowdReaction, prePitchCue, umpireCue } from "@feat/gameplay/broadcast/audio/reaction";
import type { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import { playTransition } from "@feat/gameplay/broadcast/model/play";
import { broadcastHidden, onBroadcastVisibility } from "@feat/gameplay/broadcast/pip/visibility";
import type { PlaybackState, ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import { classicContactMs } from "@feat/gameplay/components/Ball/constants";
import { SPEED_FAST, SPEED_SLOW } from "@feat/gameplay/components/GameControls/constants";
import { useGameContext, useSimulationEvent } from "@feat/gameplay/context/index";
import { isAnnouncementPlaying } from "@feat/gameplay/utils/announce";

import { useClassicMusic } from "./useClassicMusic";

interface StadiumSettings {
  volumes: BroadcastVolumes;
  mode: ViewMode;
  playback: PlaybackState;
  gameStarted?: boolean;
  pacer?: BroadcastPacer;
}

/** One mixer per field, including while the 3D bundle loads or falls back.
 * Only Classic needs timers. The renderer samples its own visible contacts. */
export function useStadiumAudio({
  volumes,
  mode,
  playback,
  gameStarted = false,
  pacer,
}: StadiumSettings) {
  const audio = React.useRef<BroadcastAudio | null>(null);
  const event = useSimulationEvent();
  const { gameOver } = useGameContext();
  const consumed = React.useRef(event?.sequence);
  const { speed, paused } = playback;
  const cleared = event === null;
  const muted = !volumes.ambience && !volumes.effects && !volumes.crowd && !volumes.music;
  const classicMusic = mode === "classic" && Boolean(volumes.music);

  React.useLayoutEffect(() => {
    pacer?.setStadiumMixer(true);
    return () => pacer?.setStadiumMixer(false);
  }, [pacer]);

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
    if (mode === "broadcast") {
      const settled = gameOver && event?.sequence === consumed.current;
      audio.current?.setPaused(paused || speed <= SPEED_FAST || settled);
    }
  }, [mode, paused, speed, gameOver, event?.sequence]);

  React.useLayoutEffect(() => {
    const mixer = audio.current;
    const fresh = event && event.sequence !== consumed.current;
    consumed.current = event?.sequence;
    if (!mixer || mode !== "classic") return;
    const play = fresh && !muted && !broadcastHidden() && speed > SPEED_FAST;
    // Restoring a final score or switching views must not restart the
    // ballpark. Only a newly delivered event owns a final reaction.
    mixer.setPaused(speed <= SPEED_FAST || ((paused || gameOver) && !play));
    if (!play || !event) return;
    const { outcome, before, after } = event;
    const { kind } = outcome;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cancel = () => {
      timers.forEach(clearTimeout);
      if (paused || gameOver) mixer.setPaused(true);
    };
    const hide = () => {
      if (broadcastHidden()) cancel();
    };
    const contact = classicContactMs(outcome);
    if (contact !== null) {
      const sound = "contact" in outcome || kind === "foul" ? "bat" : "glove";
      if (contact === 0) mixer.cue(sound);
      else timers.push(setTimeout(() => mixer.cue(sound), contact));
    }
    if (speed >= SPEED_SLOW) {
      const open = contact !== null && prePitchCue(before);
      const call = umpireCue(kind, "swung" in outcome ? outcome.swung : undefined);
      if (open) mixer.cue(open);
      if (call) timers.push(setTimeout(() => mixer.cue(call), speed - 180));
    }
    const reaction = crowdReaction({ kind, before, after });
    if (reaction) {
      const win = reaction === "cheer" && playTransition(before, after).walkOff;
      timers.push(
        setTimeout(() => {
          if (win) mixer.cue(reaction, { walkOff: true });
          else mixer.cue(reaction);
        }, speed - 35),
      );
    }
    // A manual result, like the final out, can finish an existing phrase.
    // Pause the looping beds immediately after the reaction starts.
    if (gameOver || paused)
      timers.push(setTimeout(() => mixer.setPaused(true, { finishCues: true }), speed + 100));
    const unsubscribeVisibility = onBroadcastVisibility(hide);
    return () => {
      cancel();
      unsubscribeVisibility();
    };
  }, [event, mode, muted, paused, speed, gameOver]);

  React.useLayoutEffect(() => {
    audio.current?.setVolumes(volumes);
  }, [volumes]);

  useClassicMusic({ audio, enabled: classicMusic, gameStarted, pacer, paused, speed });

  return audio;
}
