import * as React from "react";

import { commentaryInterval } from "@feat/gameplay/broadcast/commentary/pacing";
import { buildCommentary } from "@feat/gameplay/broadcast/commentary/plan";
import { openBooth } from "@feat/gameplay/broadcast/commentary/voiceBank";
import type { BroadcastPacing } from "@feat/gameplay/broadcast/model/pacing";
import { SPEED_FAST } from "@feat/gameplay/components/GameControls/constants";
import { useSimulationEvents } from "@feat/gameplay/context/index";
import {
  cancelAnnouncements,
  setAnnouncementVolume,
  setSpeechRate,
  speakCommentary,
} from "@feat/gameplay/utils/announce";

import type { TeamWithRoster } from "@storage/types";

import { useCommentaryStyle, useVoicePack } from "./useCommentaryStyle";
import { useOutcomeCue } from "./useOutcomeCue";

interface CommentarySettings {
  presentationPacing?: BroadcastPacing;
  speed: number;
  paused: boolean;
  volume: number;
  gameStarted: boolean;
  awayTeamDoc: TeamWithRoster | null;
  homeTeamDoc: TeamWithRoster | null;
}

/** One owner for both Classic and 3D. Changes of camera, mode, roster metadata
 * or settings must never replay a past event or narrate a restored snapshot. */
export function useGameCommentary({
  speed,
  presentationPacing,
  paused,
  volume,
  gameStarted,
  awayTeamDoc,
  homeTeamDoc,
}: CommentarySettings): void {
  const events = useSimulationEvents();
  const [style] = useCommentaryStyle();
  const [voicePack] = useVoicePack();
  const { event: latest, cue, cancel } = useOutcomeCue(presentationPacing);
  const stop = React.useCallback(() => {
    cancel();
    cancelAnnouncements();
  }, [cancel]);
  const consumed = React.useRef(latest?.sequence ?? 0);
  const enabled = gameStarted && speed > 0 && volume > 0;
  const cleared = latest === null;
  const recorded = enabled && voicePack && style === "tv" && commentaryInterval(speed) > SPEED_FAST;

  React.useEffect(() => {
    if (recorded) return openBooth();
  }, [recorded]);

  React.useEffect(() => {
    setAnnouncementVolume(volume);
  }, [volume]);

  React.useEffect(() => {
    setSpeechRate(speed);
    return stop;
  }, [speed, stop, presentationPacing, style, recorded]);

  React.useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stop]);

  React.useEffect(() => {
    if (!enabled || paused || cleared) stop();
  }, [enabled, paused, cleared, stop]);

  React.useEffect(() => {
    const sequence = events.at(-1)?.sequence;
    if (!sequence || sequence <= consumed.current) return;
    consumed.current = sequence;
    if (!enabled || document.hidden) return;
    // Pause cancels stale speech, but the scheduler stops dispatching. A new
    // event while paused is an explicit action (e.g. a manager substitution).
    const plan = buildCommentary(events, {
      speed,
      style,
      recorded,
      explicit: paused,
      rosters: [awayTeamDoc, homeTeamDoc],
    });
    if (plan) {
      const timed = presentationPacing?.waitForOutcome ? { ...plan, delayMs: 0 } : plan;
      cue(() => speakCommentary(timed));
    }
  }, [
    events,
    enabled,
    paused,
    speed,
    awayTeamDoc,
    homeTeamDoc,
    cue,
    presentationPacing,
    style,
    recorded,
  ]);
}
