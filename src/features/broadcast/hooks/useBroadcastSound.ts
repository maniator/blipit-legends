import * as React from "react";

import { createStadiumAudio } from "@feat/broadcast/audio";
import type { AudioChannel, StadiumAudio } from "@feat/broadcast/audio/types";
import type { BoothConductor, VoicePack } from "@feat/broadcast/booth";
import {
  createBoothConductor,
  createCommentaryWriter,
  createVoiceEngine,
  createVoicePack,
} from "@feat/broadcast/booth";
import type { BoothLine, VoiceEngine, VoiceEngineKind } from "@feat/broadcast/booth/types";
import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import { effectiveVolume } from "@feat/broadcast/components/settings";
import { RATE } from "@feat/broadcast/director/Director";
import type { Cue, PlayScript } from "@feat/broadcast/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import { setAnnouncementsSuppressed } from "@feat/gameplay/utils/announce";

import { boothRequests } from "./boothRequests";

const CHANNELS: AudioChannel[] = ["booth", "crowd", "effects", "music", "pa"];
/** Longest the first play waits for the announcers to find their voices. */
const BOOTH_PATIENCE_MS = 6000;
/** Seconds after which a cue is history and would only confuse. */
const STALE = { sound: 0.4, umpire: 0.8, crowd: 1.5, organ: 2, booth: 1.5 } as const;

export interface BroadcastSound {
  onScript: (script: PlayScript) => void;
  onCue: (cue: Cue, script: PlayScript, late: number) => void;
  onFlush: () => void;
  /** Resolves when the booth can speak, or after a while if it cannot. Never rejects. */
  whenReady: () => Promise<void>;
  audio: () => StadiumAudio | null;
  caption: BoothLine | null;
  voice: VoiceEngineKind;
  /** Why the booth gave up the studio voices, in words for the viewer. */
  voiceReason: string | null;
  pack: VoicePack | null;
}

interface Options {
  identity: string;
  game: string;
  settings: BroadcastSettings;
  paused: boolean;
  /** Reads the game as the simulator knows it, for resetting the booth's memory. */
  state: () => State;
}

/** Stadium sound and the booth, for as long as the broadcast is on screen. */
export const useBroadcastSound = (options: Options): BroadcastSound => {
  const { identity, game, settings, paused, state } = options;
  const audioRef = React.useRef<StadiumAudio | null>(null);
  const boothRef = React.useRef<BoothConductor | null>(null);
  const engineRef = React.useRef<VoiceEngine | null>(null);
  const [caption, setCaption] = React.useState<BoothLine | null>(null);
  const [voice, setVoice] = React.useState<VoiceEngineKind>("silent");
  const [voiceReason, setVoiceReason] = React.useState<string | null>(null);
  const [pack, setPack] = React.useState<VoicePack | null>(null);
  const latest = React.useRef({ settings, state, paused });
  latest.current = { settings, state, paused };

  const checked = React.useRef<Promise<unknown>>(Promise.resolve());

  const applyVolumes = React.useCallback(() => {
    const { settings: now } = latest.current;
    for (const channel of CHANNELS)
      audioRef.current?.setVolume(channel, effectiveVolume(now, channel));
    const booth = effectiveVolume(now, "booth");
    // Studio voices run through the mixer; the device voice does not.
    engineRef.current?.setVolume(engineRef.current.kind === "device" ? booth : Math.sign(booth));
  }, []);

  React.useEffect(() => {
    const audio = createStadiumAudio({ identity, game });
    audioRef.current = audio;
    setAnnouncementsSuppressed(true);
    applyVolumes();
    const unlock = () => void audio.unlock();
    unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);

    const voices = createVoicePack(`${import.meta.env.BASE_URL}broadcast/voices/`);
    let live = true;
    let status = "";
    const openBooth = () => {
      boothRef.current?.dispose();
      engineRef.current?.dispose();
      const engine = createVoiceEngine({
        output: () => audio.boothInput(),
        pack: voices,
        onKindChange: (kind, reason) => {
          if (!live) return;
          setVoice(kind);
          setVoiceReason(reason);
        },
      });
      const writer = createCommentaryWriter();
      writer.reset(latest.current.state());
      engineRef.current = engine;
      boothRef.current = createBoothConductor({ writer, engine, onLine: setCaption });
      boothRef.current.setPaused(latest.current.paused);
      setVoice(engine.kind);
      setVoiceReason(null);
      applyVolumes();
    };
    openBooth();
    const stopWatching = voices.subscribe((next) => {
      const changed = next.status !== status && (next.status === "ready" || status === "ready");
      status = next.status;
      if (live && changed) openBooth();
    });
    // The check may reopen the booth, so nothing should be said before it is over.
    checked.current = voices.check().then(
      () => live && setPack(voices),
      () => undefined,
    );

    return () => {
      live = false;
      stopWatching();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      boothRef.current?.dispose();
      engineRef.current?.dispose();
      boothRef.current = null;
      engineRef.current = null;
      audioRef.current = null;
      audio.dispose();
      setAnnouncementsSuppressed(false);
    };
  }, [identity, game, applyVolumes]);

  React.useEffect(applyVolumes, [applyVolumes, settings]);

  React.useEffect(() => {
    audioRef.current?.setPaused(paused);
    boothRef.current?.setPaused(paused);
  }, [paused]);

  const onScript = React.useCallback((script: PlayScript) => {
    const { commentary, pacing } = latest.current.settings;
    boothRef.current?.plan(boothRequests(script, { style: commentary, rate: RATE[pacing] }));
  }, []);

  const onCue = React.useCallback((cue: Cue, script: PlayScript, late: number) => {
    const audio = audioRef.current;
    if (!audio || cue.kind === "reveal" || late > STALE[cue.kind]) return;
    switch (cue.kind) {
      case "sound":
        audio.playSound(cue.sound, cue.at, cue.gain);
        break;
      case "umpire":
        audio.playUmpire(cue.call);
        break;
      case "crowd":
        audio.playCrowd(cue.reaction, cue.intensity, cue.favors);
        break;
      case "organ":
        audio.playOrgan(cue.piece, { maxDuration: cue.maxDuration });
        break;
      case "booth":
        if (cue.beat === "windup") audio.fadeOrgan(0.8);
        boothRef.current?.cue(script.event.seq, cue.beat);
    }
  }, []);

  const onFlush = React.useCallback(() => {
    audioRef.current?.flush();
    boothRef.current?.flush();
  }, []);

  const whenReady = React.useCallback(async () => {
    const { settings: now } = latest.current;
    if (now.pacing === "instant" || effectiveVolume(now, "booth") === 0) return;
    const patience = new Promise((resolve) => setTimeout(resolve, BOOTH_PATIENCE_MS));
    await Promise.race([
      patience,
      checked.current.then(() => boothRef.current?.whenReady(BOOTH_PATIENCE_MS)),
    ]).catch(() => undefined);
  }, []);

  const audio = React.useCallback(() => audioRef.current, []);
  return {
    onScript,
    onCue,
    onFlush,
    whenReady,
    audio,
    caption,
    voice,
    voiceReason,
    pack,
  };
};
