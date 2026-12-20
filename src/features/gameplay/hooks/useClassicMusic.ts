import * as React from "react";

import type { BroadcastAudio } from "@feat/gameplay/broadcast/audio";
import { afterPlay } from "@feat/gameplay/broadcast/audio/musicCue";
import { broadcastEventKey } from "@feat/gameplay/broadcast/model/eventKey";
import { type BroadcastPacer, introductionKey } from "@feat/gameplay/broadcast/model/pacing";
import { broadcastHidden, onBroadcastVisibility } from "@feat/gameplay/broadcast/pip/visibility";
import type { PlaybackState } from "@feat/gameplay/broadcast/ui/preferences";
import { classicContactMs } from "@feat/gameplay/components/Ball/constants";
import { SPEED_FAST } from "@feat/gameplay/components/GameControls/constants";
import { useGameContext, useSimulationEvent } from "@feat/gameplay/context/index";
import { isSpeechPending } from "@feat/gameplay/utils/announce";

interface ClassicMusic extends PlaybackState {
  audio: React.RefObject<BroadcastAudio | null>;
  enabled: boolean;
  gameStarted: boolean;
  pacer?: BroadcastPacer;
}

/** Classic has no frame sampler. Only new plays can schedule a reply, and
 * only a successfully started phrase can reserve time before autoplay. */
export function useClassicMusic({
  audio,
  enabled,
  gameStarted,
  speed,
  paused,
  pacer,
}: ClassicMusic) {
  const event = useSimulationEvent();
  const { gameInstanceId, teams, gameOver, inning, atBat, pitchKey, pendingDecision } =
    useGameContext();
  const consumed = React.useRef(event?.sequence);
  const opening =
    !event && gameStarted && !gameOver && inning === 1 && atBat === 0 && pitchKey === 0;

  React.useLayoutEffect(() => {
    const fresh = event && event.sequence !== consumed.current;
    consumed.current = event?.sequence;
    const mixer = audio.current;
    if (
      !mixer?.music ||
      !pacer ||
      !enabled ||
      speed <= SPEED_FAST ||
      pendingDecision ||
      broadcastHidden()
    )
      return;
    if (!fresh && !(opening && !paused)) return;
    const song = event
      ? afterPlay({ kind: event.outcome.kind, before: event.before, after: event.after })
      : "opening";
    if (!song) return;

    const key = event
      ? broadcastEventKey(gameInstanceId, teams, event.sequence)
      : introductionKey({ gameId: gameInstanceId, teams });
    // A Classic strike reaches the plate at 630 ms. Leave the last part
    // of the normal interval for the result, even on a slower delivery.
    const delay = event ? Math.max((classicContactMs(event.outcome) ?? 0) + 5, speed - 90) : 60;
    let playing = false;
    const timer = setTimeout(() => {
      if (broadcastHidden() || (!event && !pacer.introduce(key))) return;
      const cue = { key, song, park: teams[1], elapsed: 0 };
      // Include a queued reply, not just the voice currently on the mic.
      const seconds =
        mixer.music?.(song === "break" ? { ...cue, speechPending: isSpeechPending } : cue) ?? 0;
      playing = seconds > 0;
      if (playing && !paused && !gameOver) pacer.holdClassicMusic(seconds * 1000 + 60);
    }, delay);
    const cancel = () => {
      clearTimeout(timer);
      if (!playing) return;
      playing = false;
      pacer.holdClassicMusic(0);
      mixer.music?.();
    };
    const unsubscribe = onBroadcastVisibility(() => {
      if (broadcastHidden()) cancel();
    });
    return () => {
      cancel();
      unsubscribe();
    };
  }, [
    audio,
    enabled,
    event,
    gameInstanceId,
    gameOver,
    opening,
    pacer,
    paused,
    pendingDecision,
    speed,
    teams,
  ]);
}
