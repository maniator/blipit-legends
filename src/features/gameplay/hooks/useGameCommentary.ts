import * as React from "react";

import {
  clearNeuralLines,
  prepareNeuralExchange,
} from "@feat/gameplay/broadcast/commentary/neural";
import { commentaryInterval } from "@feat/gameplay/broadcast/commentary/pacing";
import { connectPack } from "@feat/gameplay/broadcast/commentary/pack/controller";
import { buildCommentary } from "@feat/gameplay/broadcast/commentary/plan";
import type { CommentaryPlan } from "@feat/gameplay/broadcast/commentary/types";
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

import { useAnnouncer, useCommentaryStyle, useVoicePack } from "./useCommentaryStyle";
import { useNeuralVoices } from "./useNeuralVoices";
import { useOutcomeCue } from "./useOutcomeCue";
import { usePronunciations } from "./usePronunciations";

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
  const { pronunciations } = usePronunciations();
  const [voicePack] = useVoicePack();
  const { neural, pair } = useNeuralVoices();
  const { channel: lead, voices } = useAnnouncer("lead");
  const { channel: analyst } = useAnnouncer("analyst");
  const { event: latest, cue, cancel } = useOutcomeCue(presentationPacing);
  const stop = React.useCallback(() => {
    cancel();
    clearNeuralLines();
    cancelAnnouncements();
  }, [cancel]);
  const consumed = React.useRef(latest?.sequence ?? 0);
  const enabled = gameStarted && speed > 0 && volume > 0 && (lead.level > 0 || analyst.level > 0);
  const cleared = latest === null;
  const recorded =
    enabled &&
    voicePack &&
    (!lead.voice || !analyst.voice) &&
    commentaryInterval(speed) > SPEED_FAST;

  React.useEffect(() => {
    if (recorded) return openBooth({ neural });
  }, [recorded, neural]);

  React.useEffect(() => {
    if (recorded && neural) return connectPack(pair);
  }, [recorded, neural, pair]);

  React.useEffect(() => {
    setAnnouncementVolume(volume, { lead, analyst });
  }, [volume, lead, analyst]);

  React.useEffect(() => {
    setSpeechRate(speed);
    return stop;
  }, [speed, stop, presentationPacing, style, recorded, neural, pair]);

  React.useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stop]);

  React.useEffect(() => {
    if (!enabled || cleared) stop();
    // Stop audible speech immediately. An unrevealed outcome still belongs
    // to the frozen play and can be called if it resumes before the reveal.
    else if (paused) cancelAnnouncements();
  }, [enabled, paused, cleared, stop]);

  const speakOutcome = React.useEffectEvent((plan: CommentaryPlan, explicit: boolean) => {
    if (enabled && (!paused || explicit)) speakCommentary(plan);
  });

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
      pronunciations,
      recorded,
      noDeviceVoices: !voices.length,
      explicit: paused,
      rosters: [awayTeamDoc, homeTeamDoc],
    });
    if (plan) {
      const timed = presentationPacing?.waitForOutcome ? { ...plan, delayMs: 0 } : plan;
      const discard = recorded ? prepareNeuralExchange(plan, { lead, analyst }) : undefined;
      cue(() => speakOutcome(timed, paused));
      return discard;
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
    lead,
    analyst,
    pronunciations,
    voices,
  ]);
}
