import * as React from "react";

import type { Conversation } from "@feat/gameplay/broadcast/commentary/conversation";
import { prepareOpening } from "@feat/gameplay/broadcast/commentary/intermission";
import { prepareLiveReads } from "@feat/gameplay/broadcast/commentary/liveCalls";
import {
  clearNeuralLines,
  neuralAvailable,
  prepareNeuralExchange,
} from "@feat/gameplay/broadcast/commentary/neural";
import { commentaryInterval } from "@feat/gameplay/broadcast/commentary/pacing";
import { connectPack, subscribePack } from "@feat/gameplay/broadcast/commentary/pack/controller";
import { buildCommentary } from "@feat/gameplay/broadcast/commentary/plan";
import type { CommentaryPlan } from "@feat/gameplay/broadcast/commentary/types";
import { openBooth } from "@feat/gameplay/broadcast/commentary/voiceBank";
import type { BroadcastPacing } from "@feat/gameplay/broadcast/model/pacing";
import { BROADCAST_REALISTIC_PACE_MS } from "@feat/gameplay/broadcast/pacingConstants";
import { broadcastHidden, onBroadcastVisibility } from "@feat/gameplay/broadcast/pip/visibility";
import { SPEED_FAST } from "@feat/gameplay/components/GameControls/constants";
import {
  useGameContext,
  useSimulationCommandReader,
  useSimulationEvents,
} from "@feat/gameplay/context/index";
import {
  cancelAnnouncements,
  setAnnouncementVolume,
  setSpeechRate,
  speakCommentary,
} from "@feat/gameplay/utils/announce";

import type { TeamWithRoster } from "@storage/types";

import { useCommentaryHistory } from "./useCommentaryHistory";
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
  const { gameInstanceId, pitchKey } = useGameContext();
  const restoreVersion = useSimulationCommandReader()?.restoreVersion;
  const conversation = React.useRef<Conversation>({});
  const [style] = useCommentaryStyle();
  const { pronunciations } = usePronunciations();
  const [voicePack] = useVoicePack();
  const { neural, pair } = useNeuralVoices();
  const ready = React.useSyncExternalStore(subscribePack, neuralAvailable);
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
  const fullCommentary = enabled && commentaryInterval(speed) > SPEED_FAST;
  const recorded = fullCommentary && voicePack && (!lead.voice || !analyst.voice);
  const readHistory = useCommentaryHistory(
    fullCommentary &&
      (voices.length > 0 || ready || (!recorded && !!window.speechSynthesis?.speak)),
  );

  React.useEffect(() => {
    conversation.current = {};
  }, [gameInstanceId, gameStarted, restoreVersion]);

  React.useEffect(() => {
    if (recorded) return openBooth({ neural, pair });
  }, [recorded, neural, pair]);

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
      if (broadcastHidden()) stop();
    };
    return onBroadcastVisibility(onVisibility);
  }, [stop]);

  React.useEffect(() => {
    if (!enabled || cleared) stop();
    // Stop audible speech immediately. An unrevealed outcome still belongs
    // to the frozen play and can be called if it resumes before the reveal.
    else if (paused) cancelAnnouncements();
  }, [enabled, paused, cleared, stop]);

  React.useEffect(() => {
    if (ready && recorded && neural && pitchKey === 0) return prepareOpening();
  }, [ready, recorded, neural, gameInstanceId, pitchKey]);

  const speakOutcome = React.useEffectEvent((plan: CommentaryPlan, explicit: boolean) => {
    if (enabled && (!paused || explicit)) speakCommentary(plan);
  });

  React.useEffect(() => {
    const sequence = events.at(-1)?.sequence;
    if (!sequence || sequence <= consumed.current) return;
    consumed.current = sequence;
    if (!enabled || broadcastHidden()) return;
    // Pause cancels stale speech, but the scheduler stops dispatching. A new
    // event while paused is an explicit action (e.g. a manager substitution).
    const plan = buildCommentary(events, {
      directedBreak: Boolean(presentationPacing?.waitForOutcome) && fullCommentary,
      speed,
      style,
      pronunciations,
      recorded,
      history: readHistory(),
      conversation: lead.level && analyst.level ? conversation.current : undefined,
      // A ready worker can miss a reveal. Keep recorded Radio coverage
      // when the device cannot supply an immediate reading.
      // The system default can speak before voiceschanged supplies a list.
      // A selected device lead cannot play a studio-only score reply.
      noDeviceVoices:
        !voices.length && !(lead.voice && lead.level && window.speechSynthesis?.speak),
      leadMuted: !lead.level,
      analystMuted: !analyst.level,
      explicit: paused,
      rosters: [awayTeamDoc, homeTeamDoc],
    });
    if (plan) {
      const timed = presentationPacing?.waitForOutcome ? { ...plan, delayMs: 0 } : plan;
      const live =
        recorded &&
        !lead.voice &&
        lead.level &&
        presentationPacing?.waitForOutcome &&
        speed >= BROADCAST_REALISTIC_PACE_MS
          ? prepareLiveReads(events.at(-1)!)
          : undefined;
      const discard = recorded ? prepareNeuralExchange(plan, { lead, analyst }) : undefined;
      cue(() => speakOutcome(timed, paused));
      return () => {
        live?.();
        discard?.();
      };
    }
  }, [
    events,
    fullCommentary,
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
    readHistory,
  ]);
}
