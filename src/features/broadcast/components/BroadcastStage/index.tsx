import * as React from "react";

import { playName, track } from "@feat/broadcast/analytics/events";
import { useBroadcastAnalytics } from "@feat/broadcast/analytics/useBroadcastAnalytics";
import { useStuckReport } from "@feat/broadcast/analytics/useStuckReport";
import BroadcastOverlay from "@feat/broadcast/components/BroadcastOverlay";
import MatchupStrip from "@feat/broadcast/components/MatchupStrip";
import type {
  AlertControls,
  ManagerControls,
  ReplayControls,
} from "@feat/broadcast/components/props";
import ReplayWipe from "@feat/broadcast/components/ReplayWipe";
import { scorebugView } from "@feat/broadcast/components/scorebugView";
import { useBroadcastSettings } from "@feat/broadcast/components/settings";
import { useDocumentHidden } from "@feat/broadcast/components/useDocumentHidden";
import { useFullscreen } from "@feat/broadcast/components/useFullscreen";
import { Director } from "@feat/broadcast/director/Director";
import { replaysFor } from "@feat/broadcast/director/replays";
import { useFloatingWindow } from "@feat/broadcast/floating/useFloatingWindow";
import { useAutoReplay } from "@feat/broadcast/hooks/useAutoReplay";
import {
  autoQuality,
  useBroadcastLoop,
  useBroadcastScene,
} from "@feat/broadcast/hooks/useBroadcastScene";
import { useBroadcastSound } from "@feat/broadcast/hooks/useBroadcastSound";
import { saveOffline } from "@feat/broadcast/offline/offlineCopy";
import type { BroadcastScene } from "@feat/broadcast/renderer/scene/BroadcastScene";
import { teamLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import {
  useAuthoritativeGameContext,
  useGameContext,
  usePlayEvents,
} from "@feat/gameplay/context/index";
import { usePresentationGate } from "@feat/gameplay/context/presentation";
import { useMediaQuery } from "usehooks-ts";

import { excitementOf } from "./excitement";
import { Loading, StageFrame } from "./styles";

export interface BroadcastStageProps {
  manager: ManagerControls;
  alerts: AlertControls;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  onNewGame?: () => void;
  isCommitting: boolean;
  /** 3D cannot run here; the host goes back to Classic and says why. */
  onUnavailable: (reason: string) => void;
}

const REPLAY_REFRESH_MS = 100;
const SAVE_DELAY_MS = 10_000;
/** The viewer asked their browser to use less data. */
const saverMode = (): boolean =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

const BroadcastStage: React.FunctionComponent<BroadcastStageProps> = ({
  manager,
  alerts,
  paused,
  onPausedChange,
  onNewGame,
  isCommitting,
  onUnavailable,
}) => {
  const live = useAuthoritativeGameContext();
  const shown = useGameContext();
  const events = usePlayEvents();
  const gate = usePresentationGate();
  const [settings, setSettings] = useBroadcastSettings();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const stageRef = React.useRef<HTMLElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fullscreen = useFullscreen(stageRef);

  const liveRef = React.useRef(live);
  liveRef.current = live;
  const identity = live.teams[1];
  const sound = useBroadcastSound({
    identity,
    game: live.teams.join(" at "),
    settings,
    paused,
    state: React.useCallback(() => liveRef.current, []),
  });

  const sceneRef = React.useRef<BroadcastScene | null>(null);
  const soundRef = React.useRef(sound);
  soundRef.current = sound;
  const deciding = live.pendingDecision !== null;
  const replayOptions = React.useRef({ pacing: settings.pacing, enabled: false, deciding });
  const [director] = React.useState(() => {
    const seq = events[events.length - 1]?.seq ?? 0;
    const created = new Director(
      settings.pacing,
      {
        onScript: (script) => soundRef.current.onScript(script),
        onCue: (cue, script, late) => {
          soundRef.current.onCue(cue, script, late);
          if (cue.kind === "crowd")
            sceneRef.current?.react(cue.reaction, cue.intensity, cue.favors);
        },
        onOver: (script) => replaysFor(script, replayOptions.current),
        onFlush: () => soundRef.current.onFlush(),
      },
      seq,
    );
    const { inning, atBat: battingTeam } = live;
    created.standBy({ kind: "session", seq, before: live, after: live, inning, battingTeam });
    return created;
  });
  const show = React.useSyncExternalStore(director.subscribe, director.snapshot);

  const looks = teamLooks(live);
  const status = useBroadcastScene({
    canvas: canvasRef,
    settings,
    looks,
    identity,
    reducedMotion,
  });
  sceneRef.current = status.phase === "ready" ? status.scene : null;

  // The simulator may only continue once there is a picture to show it in.
  const attach = gate?.attach;
  const ready = status.phase === "ready";
  const { whenReady } = sound;
  React.useEffect(() => {
    if (!attach || !ready) return;
    let live = true;
    // The park is on screen meanwhile; the first pitch waits so the welcome is not cut off.
    void whenReady().then(() => live && attach(director));
    return () => {
      live = false;
      attach(null);
    };
  }, [attach, director, ready, whenReady]);

  // From now on 3D should work without a connection too. The game's own loading comes first.
  React.useEffect(() => {
    if (!ready || saverMode()) return;
    const timer = window.setTimeout(() => void saveOffline(), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  // Lets local tooling step the clock and film chosen moments; absent from production builds.
  React.useEffect(() => {
    if (!import.meta.env.DEV || status.phase !== "ready") return;
    Object.assign(window, { broadcastDebug: { director, scene: status.scene } });
  }, [director, status]);

  const seen = React.useRef(events[events.length - 1]?.seq ?? 0);
  React.useEffect(() => {
    const fresh = events.filter((event) => event.seq > seen.current);
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].seq;
    director.enqueue(fresh);
  }, [director, events]);

  React.useEffect(() => director.setPacing(settings.pacing), [director, settings.pacing]);
  React.useEffect(() => director.setPaused(paused), [director, paused]);

  React.useEffect(() => {
    if (status.phase === "failed") onUnavailable(status.reason);
  }, [status, onUnavailable]);

  const managing = manager.controls?.managerMode === true && !shown.gameOver;
  const floating = useFloatingWindow({
    host: stageRef,
    info: {
      view: scorebugView(shown),
      teams: looks,
      decision: managing ? shown.pendingDecision : null,
      paused,
      replaying: show.replaying,
    },
    onPausedChange,
  });

  const last = events[events.length - 1];
  const countFrame = useBroadcastAnalytics({
    settings,
    status,
    fullScreen: fullscreen.active,
    popOut: floating.active,
    paused,
    managing: manager.controls?.managerMode === true,
    gameOver: shown.gameOver,
    // A finished game loaded from a save was not watched here.
    finalPlay: shown.gameOver && last && "endsGame" in last && last.endsGame ? last.seq : null,
  });
  useStuckReport({
    show,
    last,
    // Spectators have no manager controls, and their game starts by itself.
    started: manager.controls?.gameStarted ?? true,
    popOut: floating.active,
    waitingForSomeone:
      !ready ||
      paused ||
      (live.gameOver && show.settled) ||
      !!live.pendingDecision ||
      gate?.held === true,
  });
  const reportMoment = (moment: "skip" | "replay") => {
    const script = director.frame()?.script;
    if (script) track("broadcast_moment", { moment, play: playName(script.event) });
  };

  const hidden = useDocumentHidden();
  const unseen = hidden && !floating.active;
  replayOptions.current = {
    pacing: settings.pacing,
    // Someone who picked their own camera keeps it, and a page nobody sees must not wait for one.
    enabled: settings.replays && settings.camera === "auto" && !unseen,
    deciding,
  };
  const { autoReplay, skip } = useAutoReplay({
    director,
    show,
    stage: stageRef,
    wanted: replayOptions.current.enabled && !deciding,
    onSkip: () => reportMoment("skip"),
  });

  // While only the floating window can be seen, draw no more than it shows.
  const { size: floatingSize } = floating;
  const onlyFloating = hidden && floating.active;
  React.useEffect(() => {
    const element = stageRef.current;
    if (!element || status.phase !== "ready") return;
    const small = onlyFloating ? floatingSize() : null;
    if (small) {
      status.scene.resize(small.width, small.height);
      return;
    }
    const fit = () => status.scene.resize(element.clientWidth, element.clientHeight);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [status, onlyFloating, floatingSize]);

  const { score, inning, atBat, balls, strikes, outs } = shown;
  const [awayScore, homeScore] = score;
  React.useEffect(() => {
    if (status.phase !== "ready") return;
    status.scene.setScoreboard({
      away: looks[0].abbreviation,
      home: looks[1].abbreviation,
      score: [awayScore, homeScore],
      inning,
      half: atBat,
      balls,
      strikes,
      outs,
    });
    sound.audio()?.setExcitement(excitementOf(shown));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, awayScore, homeScore, inning, atBat, balls, strikes, outs]);

  const [clip, setClip] = React.useState<{ position: number; rate: number } | null>(null);
  const refreshed = React.useRef(0);
  useBroadcastLoop({
    director,
    status,
    camera: settings.camera,
    floating: floating.active,
    onFrame: (scene) => {
      countFrame();
      if (status.phase === "ready") floating.paint(status.canvas);
      const { position } = scene.camera;
      const forward = scene.camera.getWorldDirection(position.clone());
      sound.audio()?.setListener({
        position: [position.x, position.y, position.z],
        forward: [forward.x, forward.y, forward.z],
      });
      const replay = director.replay();
      const now = performance.now();
      if (!replay || now - refreshed.current < REPLAY_REFRESH_MS) return;
      refreshed.current = now;
      const position01 = (replay.time - replay.from) / (replay.to - replay.from);
      setClip({ position: position01, rate: replay.rate });
    },
  });

  const replay: ReplayControls | null =
    show.replaying && !autoReplay
      ? {
          position: clip?.position ?? 0,
          rate: clip?.rate ?? 0.5,
          onSeek: (position) => director.seekReplay(position),
          onRateChange: (rate) => director.setReplayRate(rate),
          onExit: () => director.endReplay(),
        }
      : null;

  return (
    <>
      <StageFrame
        ref={stageRef}
        $fills={fullscreen.fillsViewport}
        aria-label="3D broadcast"
        data-testid="broadcast-stage"
        data-ready={ready}
      >
        <canvas ref={canvasRef} hidden />
        {status.phase === "loading" && (
          <Loading role="status">
            <p>Opening the ballpark…</p>
            <progress max={1} value={status.progress || undefined} />
          </Loading>
        )}
        {status.phase === "ready" && !reducedMotion && <ReplayWipe show={show} home={looks[1]} />}
        {status.phase === "ready" && (
          <BroadcastOverlay
            teams={looks}
            revealed={show.revealed}
            settings={settings}
            onSettingsChange={setSettings}
            playback={{
              paused,
              onPausedChange,
              onSkip: show.canSkip || autoReplay ? skip : null,
              onReplay: show.canReplay
                ? () => {
                    director.startReplay();
                    reportMoment("replay");
                  }
                : null,
              unfolding: show.unfolding,
            }}
            replay={replay}
            autoReplay={autoReplay}
            fullscreen={{ active: fullscreen.active, onToggle: fullscreen.toggle }}
            floating={
              floating.supported
                ? { active: floating.active, failed: floating.failed, onToggle: floating.toggle }
                : null
            }
            picture={{
              autoLevel: autoQuality(),
              size: () => ({ width: status.canvas.width, height: status.canvas.height }),
              onResetView: () => status.scene.resetFreeView(),
            }}
            alerts={alerts}
            voice={{ kind: sound.voice, reason: sound.voiceReason }}
            manager={manager}
            caption={sound.caption}
            reducedMotion={reducedMotion}
            onNewGame={onNewGame}
            isCommitting={isCommitting}
          />
        )}
      </StageFrame>
      {ready && <MatchupStrip />}
    </>
  );
};

export default BroadcastStage;
