import * as React from "react";

import type { ScoreboardFeed } from "@blipit/scene3d/renderer/types";
import type { BoothBeat, Cue } from "@blipit/scene3d/timeline/types";
import { createStadiumAudio } from "@feat/broadcast/audio";
import type { AudioChannel, CrowdMusic, StadiumAudio } from "@feat/broadcast/audio/types";
import { walkingUp } from "@feat/broadcast/audio/walkUps";
import type { BoothConductor } from "@feat/broadcast/booth";
import {
  canReadLineups,
  commercialClips,
  createBoothConductor,
  createCommentaryWriter,
  createVoiceEngine,
  gameRecordings,
} from "@feat/broadcast/booth";
import type { BoothLine, VoiceEngine, VoiceEngineKind } from "@feat/broadcast/booth/types";
import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import { effectiveVolume, isInPark } from "@feat/broadcast/components/settings";
import { type Clip, RATE } from "@feat/broadcast/director/Director";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { RUNDOWN } from "@feat/broadcast/timeline/pregame";
import { checkStudioVoices, studioVoicePack } from "@feat/broadcast/voices/studioVoices";
import type { SwitchingEngine } from "@feat/broadcast/voices/switchingEngine";
import { createSwitchingEngine } from "@feat/broadcast/voices/switchingEngine";
import type { State } from "@feat/gameplay/context/index";
import { setAnnouncementsSuppressed } from "@feat/gameplay/utils/announce";

import { boothRequests } from "./boothRequests";
import { commercialReader, useCommercialLine } from "./useCommercialLine";

const CHANNELS: AudioChannel[] = ["booth", "crowd", "effects", "music", "pa"];
/** Longest the first play waits for the announcers to find their voices. */
const BOOTH_PATIENCE_MS = 6000;
/** Seconds after which a cue is history and would only confuse. */
const STALE = {
  sound: 0.4,
  umpire: 0.8,
  player: 0.4,
  bench: 0.6,
  crowd: 1.5,
  organ: 2,
  booth: 1.5,
} as const;

export interface BroadcastSound {
  /** `breakdown` is the close pitch as it will be shown again, if it will. */
  onScript: (script: PlayScript, breakdown?: Clip | null) => void;
  /** The announcers speak up during a clip. */
  onTalk: (beat: BoothBeat, script: PlayScript) => void;
  onCue: (cue: Cue, script: PlayScript, late: number) => void;
  /** Whether the batting orders of this game will be heard. */
  readsLineups: (state: State) => boolean;
  /** Writes again what is still to be said after `time`. */
  onRevised: (script: PlayScript, time: number) => void;
  onFlush: () => void;
  /** Resolves when the booth can speak, or after a while if it cannot. Never rejects. */
  whenReady: () => Promise<void>;
  audio: () => StadiumAudio | null;
  /** Which line of the commercial before the half on screen is being said, for the big screen. */
  commercialLine: (shown: State) => ScoreboardFeed["commercialLine"];
  caption: BoothLine | null;
  voice: VoiceEngineKind;
  /** Why the booth gave up the studio voices, in words for the viewer. */
  voiceReason: string | null;
}

interface Options {
  identity: string;
  game: string;
  settings: BroadcastSettings;
  paused: boolean;
  /** Reads the game as the simulator knows it, for resetting the booth's memory. */
  state: () => State;
  /** Tells the stands what the organ is playing, and null when it stops. */
  onMusic: (music: CrowdMusic | null) => void;
}

/** With nobody broadcasting to the seats, the commercial comes from the park's loudspeakers. */
const playInPark = (
  audio: StadiumAudio,
  { event, cues }: PlayScript,
  settings: BroadcastSettings,
  onLine: (line: number | null) => void,
): void => {
  if (commercialReader(settings) !== "loudspeakers") return;
  const [from, until] = (["half_break", "windup"] as const).map(
    (beat) => cues.find((cue) => cue.kind === "booth" && cue.beat === beat)?.t ?? 0,
  );
  audio.playCommercial(commercialClips(event.before), {
    maxDuration: (until - from) / RATE[settings.pacing],
    onLine,
  });
};

/** Stadium sound and the booth, for as long as the broadcast is on screen. */
export const useBroadcastSound = (options: Options): BroadcastSound => {
  const { identity, game, settings, paused, state, onMusic } = options;
  const audioRef = React.useRef<StadiumAudio | null>(null);
  const boothRef = React.useRef<BoothConductor | null>(null);
  const engineRef = React.useRef<SwitchingEngine | null>(null);
  /** A new voice that has finished loading, for the next play to start with. */
  const nextVoice = React.useRef<(() => void) | null>(null);
  const started = React.useRef(false);
  const recordingsRef = React.useRef<ReturnType<typeof gameRecordings> | null>(null);
  const [caption, setCaption] = React.useState<BoothLine | null>(null);
  const [voice, setVoice] = React.useState<VoiceEngineKind>("silent");
  const [voiceReason, setVoiceReason] = React.useState<string | null>(null);
  const latest = React.useRef({ settings, state, paused, onMusic });
  latest.current = { settings, state, paused, onMusic };

  const { onBreak, onSaid, onNumber, onOver, onCut, lineFor } = useCommercialLine();
  const onCaption = React.useCallback(
    (line: BoothLine | null) => {
      setCaption(line);
      if (commercialReader(latest.current.settings) === "booth") onSaid(line);
    },
    [onSaid],
  );

  const checked = React.useRef<Promise<unknown>>(Promise.resolve());

  const applyVolumes = React.useCallback(() => {
    const { settings: now } = latest.current;
    for (const channel of CHANNELS)
      audioRef.current?.setVolume(channel, effectiveVolume(now, channel));
    audioRef.current?.setOnAir(!isInPark(now.watching));
    engineRef.current?.setVolume(effectiveVolume(now, "booth"));
  }, []);

  React.useEffect(() => {
    const audio = createStadiumAudio({ identity, game });
    audioRef.current = audio;
    const stopListening = audio.onMusic((music) => latest.current.onMusic(music));
    setAnnouncementsSuppressed(true);
    applyVolumes();
    const unlock = () => void audio.unlock();
    unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);

    const voices = studioVoicePack();
    const recordings = gameRecordings();
    recordingsRef.current = recordings;
    let live = true;
    started.current = false;
    const createVoice = () => {
      const engine: VoiceEngine = createVoiceEngine({
        output: () => audio.boothInput(),
        pack: voices,
        recordings,
        onKindChange: (kind, reason) => {
          if (!live) return;
          if (inUse === engine) setVoice(kind);
          setVoiceReason(reason);
        },
        betweenPlays: (takeOver) => {
          if (inUse !== engine || !started.current) takeOver();
          else
            nextVoice.current = () => {
              nextVoice.current = null;
              takeOver();
            };
        },
      });
      return engine;
    };
    let inUse: VoiceEngine | null = null;
    inUse = createVoice();
    const engine = createSwitchingEngine(inUse);
    const writer = createCommentaryWriter(recordings);
    writer.reset(latest.current.state());
    engineRef.current = engine;
    boothRef.current = createBoothConductor({ writer, engine, onLine: onCaption });
    boothRef.current.setPaused(latest.current.paused);
    setVoice(engine.kind);
    setVoiceReason(null);
    applyVolumes();

    // Voices that arrive or are removed during a game warm up first, then take the next play.
    let warming: { voice: VoiceEngine; stop: AbortController } | null = null;
    const dropWarming = () => {
      warming?.stop.abort();
      warming?.voice.dispose();
      warming = null;
      nextVoice.current = null;
    };
    const changeVoice = () => {
      dropWarming();
      setVoiceReason(null);
      const mine = { voice: createVoice(), stop: new AbortController() };
      warming = mine;
      const takeOver = () => {
        warming = null;
        nextVoice.current = null;
        inUse = mine.voice;
        engine.switchTo(mine.voice);
        setVoice(mine.voice.kind);
        applyVolumes();
      };
      if (!started.current) takeOver();
      else
        void mine.voice.whenReady(mine.stop.signal).then(() => {
          if (warming === mine) nextVoice.current = takeOver;
        });
    };
    let ready = voices.getState().status === "ready";
    const stopWatching = voices.subscribe((next) => {
      if ((next.status === "ready") === ready) return;
      ready = !ready;
      changeVoice();
    });
    // The check may change the voice, so nothing should be said before it is over.
    checked.current = checkStudioVoices().catch(() => undefined);

    return () => {
      live = false;
      stopWatching();
      dropWarming();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      boothRef.current?.dispose();
      engineRef.current?.dispose();
      boothRef.current = null;
      engineRef.current = null;
      audioRef.current = null;
      audio.dispose();
      stopListening();
      setAnnouncementsSuppressed(false);
    };
  }, [identity, game, applyVolumes, onCaption]);

  React.useEffect(applyVolumes, [applyVolumes, settings]);

  React.useEffect(() => {
    audioRef.current?.setPaused(paused);
    boothRef.current?.setPaused(paused);
  }, [paused]);

  const onScript = React.useCallback(
    (script: PlayScript, breakdown: Clip | null = null) => {
      started.current = true;
      // Between plays, so nobody changes voice in the middle of a call.
      nextVoice.current?.();
      const { commentary, pacing } = latest.current.settings;
      const broadcast = { style: commentary, rate: RATE[pacing], breakdown };
      boothRef.current?.plan(boothRequests(script, broadcast));
      onBreak(script, commercialReader(latest.current.settings), boothRef.current);
    },
    [onBreak],
  );

  const onTalk = React.useCallback((beat: BoothBeat, script: PlayScript) => {
    boothRef.current?.cue(script.event.seq, beat);
  }, []);

  const onRevised = React.useCallback((script: PlayScript, time: number) => {
    const { commentary, pacing } = latest.current.settings;
    const cues = script.cues.filter(({ t }) => t > time);
    const requests = boothRequests({ ...script, cues }, { style: commentary, rate: RATE[pacing] });
    boothRef.current?.plan(requests);
  }, []);

  const readsLineups = React.useCallback((game: State) => {
    const { settings: now } = latest.current;
    if (effectiveVolume(now, "booth") === 0) return false;
    const { away, home, clear } = RUNDOWN.realistic;
    const seconds = Math.min(home! - away!, clear - home!);
    return canReadLineups(game, {
      style: now.commentary,
      seconds,
      recordings: recordingsRef.current ?? undefined,
    });
  }, []);

  const onCue = React.useCallback(
    (cue: Cue, script: PlayScript, late: number) => {
      const audio = audioRef.current;
      if (!audio || cue.kind === "reveal" || late > STALE[cue.kind]) return;
      switch (cue.kind) {
        case "sound":
          audio.playSound(cue.sound, cue.at, cue.gain);
          break;
        case "umpire":
          audio.playUmpire(cue.call);
          break;
        case "player":
          audio.playPlayer(cue.call, cue.by, cue.at);
          break;
        case "bench":
          audio.playBench(cue.line);
          break;
        case "crowd":
          audio.playCrowd(cue.reaction, cue.intensity, cue.favors);
          break;
        case "organ":
          audio.playOrgan(cue.piece, {
            maxDuration: cue.maxDuration,
            walkUp: cue.piece === "at_bat" ? walkingUp(script) : null,
          });
          break;
        case "booth":
          if (cue.beat === "windup") {
            audio.fadeOrgan(0.8);
            onOver();
          }
          if (cue.beat === "half_break")
            playInPark(audio, script, latest.current.settings, onNumber);
          boothRef.current?.cue(script.event.seq, cue.beat);
      }
    },
    [onNumber, onOver],
  );

  const onFlush = React.useCallback(() => {
    audioRef.current?.flush();
    boothRef.current?.flush();
    onCut();
  }, [onCut]);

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
  const reader = commercialReader(settings);
  const commercialLine = React.useCallback(
    (shown: State) => lineFor(shown, reader),
    [lineFor, reader],
  );
  return {
    onScript,
    onTalk,
    onCue,
    onRevised,
    readsLineups,
    onFlush,
    whenReady,
    audio,
    commercialLine,
    caption,
    voice,
    voiceReason,
  };
};
