import * as React from "react";

import { DEFAULT_SEAT } from "@blipit/scene3d/renderer/seat/seats";
import { playName, track } from "@feat/broadcast/analytics/events";
import { useBroadcastAnalytics } from "@feat/broadcast/analytics/useBroadcastAnalytics";
import { useStuckReport } from "@feat/broadcast/analytics/useStuckReport";
import { breakdownAt } from "@feat/broadcast/closePitch/breakdown";
import Binoculars from "@feat/broadcast/components/Binoculars";
import BroadcastOverlay from "@feat/broadcast/components/BroadcastOverlay";
import { highlightsRow } from "@feat/broadcast/components/highlightsRow";
import MatchupStrip from "@feat/broadcast/components/MatchupStrip";
import type {
  AlertControls,
  HighlightControls,
  ManagerControls,
  ReplayControls,
} from "@feat/broadcast/components/props";
import RadioScreen from "@feat/broadcast/components/RadioScreen";
import ReplayWipe from "@feat/broadcast/components/ReplayWipe";
import { scorebugView } from "@feat/broadcast/components/scorebugView";
import { isInPark, playsAsRadio, useBroadcastSettings } from "@feat/broadcast/components/settings";
import { useDocumentHidden } from "@feat/broadcast/components/useDocumentHidden";
import { useFullscreen } from "@feat/broadcast/components/useFullscreen";
import { usePlaysUnseen } from "@feat/broadcast/components/usePlaysUnseen";
import { Director } from "@feat/broadcast/director/Director";
import { rememberIntroduced, wasIntroduced } from "@feat/broadcast/director/introduced";
import { breakdownFor, breakdownNow, replaysFor } from "@feat/broadcast/director/replays";
import { useFloatingWindow } from "@feat/broadcast/floating/useFloatingWindow";
import type { BestPlays, Highlight } from "@feat/broadcast/highlights/bestPlays";
import { buildReel } from "@feat/broadcast/highlights/buildReel";
import { scorebugThen } from "@feat/broadcast/highlights/describe";
import { useAutoReplay } from "@feat/broadcast/hooks/useAutoReplay";
import {
  autoQuality,
  useBroadcastLoop,
  useBroadcastScene,
} from "@feat/broadcast/hooks/useBroadcastScene";
import { useBroadcastSound } from "@feat/broadcast/hooks/useBroadcastSound";
import { useHeldBack } from "@feat/broadcast/hooks/useHeldBack";
import { usePitchingPlans } from "@feat/broadcast/hooks/usePitchingPlans";
import { useStandIn } from "@feat/broadcast/hooks/useStandIn";
import { lockScreenText } from "@feat/broadcast/lockScreen/lockScreenText";
import { useLockScreen } from "@feat/broadcast/lockScreen/useLockScreen";
import { saveOffline } from "@feat/broadcast/offline/offlineCopy";
import type { BroadcastScene } from "@feat/broadcast/renderer/scene/BroadcastScene";
import { Laundry } from "@feat/broadcast/renderer/scene/dirt";
import { type SavedLooks, teamLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import {
  useAuthoritativeGameContext,
  useGameContext,
  usePlayEvents,
} from "@feat/gameplay/context/index";
import { usePresentationGate } from "@feat/gameplay/context/presentation";
import { currentSeedStr } from "@shared/utils/saves";
import { useMediaQuery } from "usehooks-ts";

import { isDeviceFull } from "@storage/deviceSpace";

import { scoreboardFeed } from "./boardStats";
import { excitementOf } from "./excitement";
import { Loading, StageFrame } from "./styles";

export interface BroadcastStageProps {
  savedLooks: SavedLooks;
  manager: ManagerControls;
  alerts: AlertControls;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  /** Whether the game should go on while its page is hidden, as radio does. */
  onPlaysUnseenChange: (playsUnseen: boolean) => void;
  onNewGame?: () => void;
  isCommitting: boolean;
  /** Best plays so far, including any not shown yet; only for use once the game is over. */
  bestPlays: BestPlays;
  /** 3D cannot run here; the host goes back to Classic and says why. */
  onUnavailable: (reason: string) => void;
  /** Why only radio works on this device, in words for the viewer. Null when 3D does too. */
  pictureProblem?: string | null;
}

const REPLAY_REFRESH_MS = 100;
const SAVE_DELAY_MS = 10_000;
/** The viewer asked their browser to use less data. */
const saverMode = (): boolean =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

const BroadcastStage: React.FunctionComponent<BroadcastStageProps> = ({
  savedLooks,
  manager,
  alerts,
  paused,
  onPausedChange,
  onPlaysUnseenChange,
  onNewGame,
  isCommitting,
  bestPlays,
  onUnavailable,
  pictureProblem = null,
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
  const currentState = React.useCallback(() => liveRef.current, []);
  const identity = live.teams[1];
  const sceneRef = React.useRef<BroadcastScene | null>(null);
  const sound = useBroadcastSound({
    identity,
    game: live.teams.join(" at "),
    settings,
    paused,
    state: currentState,
    onMusic: (music) => sceneRef.current?.keepTime(music),
  });

  const soundRef = React.useRef(sound);
  soundRef.current = sound;
  // Spectators have no manager controls, and their game starts by itself.
  const startedRef = React.useRef(true);
  startedRef.current = manager.controls?.gameStarted ?? true;
  const [laundry] = React.useState(() => new Laundry());
  const deciding = live.pendingDecision !== null;
  const replayOptions = React.useRef({ pacing: settings.pacing, enabled: false, deciding });
  const playerLooks = Object.fromEntries(
    Object.entries(savedLooks).map(([id, { players }]) => [id, players]),
  );
  const [director] = React.useState(() => {
    const seq = events[events.length - 1]?.seq ?? 0;
    const created = new Director(
      settings.pacing,
      {
        onScript: (script) => {
          laundry.watch(script);
          soundRef.current.onScript(script, breakdownFor(script, replayOptions.current));
        },
        onCue: (cue, script, late) => {
          soundRef.current.onCue(cue, script, late);
          if (cue.kind === "crowd")
            sceneRef.current?.react(cue.reaction, cue.intensity, cue.favors);
        },
        onTalk: (beat, script) => soundRef.current.onTalk(beat, script),
        cutAway: (script) =>
          breakdownFor(script, replayOptions.current) ? breakdownAt(script) : null,
        onCutAway: (script) => breakdownNow(script, replayOptions.current),
        onRevised: (script, time) => soundRef.current.onRevised(script, time),
        mayIntroduce: (state) => startedRef.current && !wasIntroduced(state),
        readsLineups: (state) => soundRef.current.readsLineups(state),
        onOver: (script) => replaysFor(script, replayOptions.current),
        onFlush: () => soundRef.current.onFlush(),
      },
      seq,
    );
    created.setSavedLooks(playerLooks);
    created.setFromStands(isInPark(settings.watching));
    const { inning, atBat: battingTeam } = live;
    created.standBy({ kind: "session", seq, before: live, after: live, inning, battingTeam });
    return created;
  });
  const show = React.useSyncExternalStore(director.subscribe, director.snapshot);
  const introducing = show.pregame !== null;
  const wasIntroducing = React.useRef(false);
  React.useEffect(() => {
    if (wasIntroducing.current && !introducing) rememberIntroduced(liveRef.current);
    wasIntroducing.current = introducing;
  }, [introducing]);

  const looks = teamLooks(live, savedLooks);
  const status = useBroadcastScene({
    canvas: canvasRef,
    settings,
    looks,
    identity,
    state: currentState,
    reducedMotion,
    laundry,
    shirtNumbers: Object.fromEntries(
      Object.entries(savedLooks).map(([id, { numbers }]) => [id, numbers]),
    ),
    playerLooks,
  });
  sceneRef.current = status.phase === "ready" ? status.scene : null;

  // The simulator may only continue once there is a picture to show it in, or the radio is on.
  const onRadio = status.phase === "sound";
  const ready = status.phase === "ready" || onRadio;
  const park = JSON.stringify([identity, looks]);
  const introduce = React.useCallback(() => {
    const { current: state } = liveRef;
    const { inning, atBat: battingTeam } = state;
    const seq = director.snapshot().revealedSeq;
    director.introduce({ kind: "session", seq, before: state, after: state, inning, battingTeam });
  }, [director]);
  const { whenReady } = sound;
  useHeldBack({ gate, source: director, park, ready, whenReady, onOpen: introduce });

  // From now on 3D should work without a connection too. The game's own loading comes first.
  React.useEffect(() => {
    if (!ready || onRadio || saverMode()) return;
    const save = () => {
      // The game itself needs what little space there is.
      if (!isDeviceFull()) void saveOffline();
    };
    const timer = window.setTimeout(save, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ready, onRadio]);

  // Lets local tooling step the clock and film chosen moments; absent from production builds.
  React.useEffect(() => {
    if (!import.meta.env.DEV || status.phase !== "ready") return;
    Object.assign(window, { broadcastDebug: { director, scene: status.scene } });
  }, [director, status]);

  const { watching } = settings;
  const { section, row, place } = settings.seat ?? DEFAULT_SEAT;
  const seated = status.phase === "ready" && watching === "seat";
  React.useEffect(() => {
    if (status.phase === "ready")
      status.scene.seat.sit(watching === "seat" ? { section, row, place } : null);
    // By value: any other setting makes a new, equal seat, and must not reset the view.
  }, [status, watching, section, row, place]);

  const inside = status.phase === "ready" && watching === "eyes";
  // By value, like the seat.
  const standIn = useStandIn(shown, events, settings.eyes);
  const eyes = JSON.stringify(standIn);
  React.useEffect(() => {
    if (status.phase === "ready")
      status.scene.eyes.choose(watching === "eyes" ? JSON.parse(eyes) : null);
  }, [status, watching, eyes]);

  const seen = React.useRef(events[events.length - 1]?.seq ?? 0);
  React.useEffect(() => {
    const fresh = events.filter((event) => event.seq > seen.current);
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].seq;
    director.enqueue(fresh);
  }, [director, events]);

  React.useEffect(() => director.setPacing(settings.pacing), [director, settings.pacing]);
  React.useEffect(() => director.setFromStands(isInPark(watching)), [director, watching]);
  React.useEffect(() => director.setPaused(paused), [director, paused]);
  const plans = usePitchingPlans(live.teams, manager.tuning.values.aiPitchingChangeAggressiveness);
  React.useEffect(() => director.setPlans(plans), [director, plans]);

  React.useEffect(() => {
    if (status.phase === "failed") onUnavailable(status.reason);
  }, [status, onUnavailable]);

  const reel = show.clip?.kind === "highlights" ? show.clip : null;
  const past = reel ? scorebugThen(reel.script.event as Highlight, reel.revealed) : null;
  /** The game as the picture has it: during highlights, as it stood at the time. */
  const onScreen = reel ? reel.script.event[reel.revealed ? "after" : "before"] : shown;
  const asRadio = playsAsRadio(settings, sound.voice);
  const silentAfterGame = shown.gameOver && !show.unfolding && !sound.caption;
  const playsUnseen = usePlaysUnseen(asRadio, silentAfterGame);
  React.useEffect(() => {
    onPlaysUnseenChange(playsUnseen);
    return () => onPlaysUnseenChange(false);
  }, [playsUnseen, onPlaysUnseenChange]);

  const managing = manager.controls?.managerMode === true && !shown.gameOver;
  const view = scorebugView(shown);
  const decision = managing ? shown.pendingDecision : null;
  const floating = useFloatingWindow({
    host: stageRef,
    info: {
      view: past ?? view,
      teams: looks,
      decision,
      paused,
      replaying: show.replaying,
    },
    opensItself: !asRadio && !onRadio && !shown.gameOver,
  });
  useLockScreen({
    playsUnseen,
    floating: floating.active,
    paused,
    onPausedChange,
    text: lockScreenText(view, shown.teamLabels ?? shown.teams, looks, decision),
  });

  // Radio has nothing to replay or float, and no camera to hear the field from.
  const { active: isFloating, toggle: toggleFloating } = floating;
  const { audio } = sound;
  React.useEffect(() => {
    if (!onRadio) return;
    director.endReplay();
    audio()?.setListener(null);
  }, [onRadio, director, audio]);
  React.useEffect(() => {
    if (onRadio && isFloating) toggleFloating();
  }, [onRadio, isFloating, toggleFloating]);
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
    started: startedRef.current,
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
    // Someone who picked their own camera or seat keeps it, and a page nobody sees must not wait for one.
    enabled: watching === "tv" && settings.replays && settings.camera === "auto" && !unseen,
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

  const commercialLine = sound.commercialLine(onScreen);
  React.useEffect(() => {
    sound.audio()?.setExcitement(excitementOf(onScreen));
    if (status.phase !== "ready") return;
    const { scene } = status;
    // Each highlight is a moment of its own, not the next thing that happened.
    const moment = reel?.script.event.seq;
    const about = { game: currentSeedStr(), pacing: settings.pacing, moment, commercialLine };
    const wantsNoise = scene.setScoreboard(scoreboardFeed(onScreen, looks, about));
    // Nobody needs help in a game that is over.
    if (!wantsNoise || onScreen !== shown) return;
    scene.react("applause", 0.9, 1);
    sound.audio()?.playCrowd("applause", 0.9, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, shown, onScreen, commercialLine, settings.pacing]);

  const [clip, setClip] = React.useState<{ position: number; rate: number } | null>(null);
  const refreshed = React.useRef(0);
  useBroadcastLoop({
    director,
    status,
    camera: settings.camera,
    floating: floating.active,
    playsUnseen,
    onFrame: (scene) => {
      countFrame();
      if (status.phase === "ready") floating.paint(status.canvas);
      const { position } = scene.camera;
      const forward = scene.camera.getWorldDirection(position.clone());
      sound.audio()?.setListener({
        position: [position.x, position.y, position.z],
        forward: [forward.x, forward.y, forward.z],
      });
      const replay = director.snapshot().clip?.kind === "manual" ? director.replay() : null;
      const now = performance.now();
      if (!replay || now - refreshed.current < REPLAY_REFRESH_MS) return;
      refreshed.current = now;
      const position01 = (replay.time - replay.from) / (replay.to - replay.from);
      setClip({ position: position01, rate: replay.rate });
    },
  });

  const highlights: HighlightControls | null = reel && {
    clip: reel,
    partial: bestPlays.partial,
    onNext: () => director.skipClip(1),
    onPrevious: () => director.skipClip(-1),
    onExit: () => director.endReplay(),
  };
  const allOver = shown.gameOver && !show.unfolding;
  const canWatchHighlights = allOver && !onRadio && bestPlays.plays.length > 0;
  const playHighlights = () => {
    // A game skipped to its end while paused would leave the stadium silent.
    onPausedChange(false);
    director.playClips(
      buildReel(bestPlays.plays, {
        fromStands: isInPark(watching),
        saved: playerLooks,
      }),
      "highlights",
    );
  };
  const watchHighlights = canWatchHighlights ? playHighlights : null;
  const replay: ReplayControls | null =
    show.replaying && !autoReplay && !reel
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
        $radio={onRadio}
        aria-label={onRadio ? "Radio broadcast" : "3D broadcast"}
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
        {onRadio && (
          <RadioScreen
            caption={sound.caption}
            state={shown.gameOver ? "over" : paused ? "paused" : "live"}
            tooFast={settings.pacing === "instant"}
            reducedMotion={reducedMotion}
            game={shown.teamLabels ?? shown.teams}
            pregame={introducing}
          />
        )}
        {status.phase === "ready" && !reducedMotion && <ReplayWipe show={show} />}
        {status.phase === "ready" && seated && <Binoculars view={status.scene.seat} />}
        {ready && (
          <BroadcastOverlay
            teams={looks}
            revealed={show.revealed}
            thrown={show.thrown}
            settings={settings}
            onSettingsChange={setSettings}
            playback={{
              paused,
              onPausedChange,
              onSkip: show.canSkip || autoReplay ? skip : null,
              onReplay:
                show.canReplay && !onRadio
                  ? () => {
                      director.startReplay();
                      reportMoment("replay");
                    }
                  : null,
              pregame: show.pregame,
              unfolding: show.unfolding,
            }}
            replay={replay}
            highlights={highlights}
            onWatchHighlights={watchHighlights}
            more={[
              highlightsRow({
                gameOver: allOver,
                onRadio,
                partial: bestPlays.partial,
                onWatch: watchHighlights,
              }),
            ]}
            autoReplay={autoReplay}
            replayComing={show.replayComing}
            fullscreen={{ active: fullscreen.active, onToggle: fullscreen.toggle }}
            floating={
              floating.supported && !onRadio
                ? { active: floating.active, failed: floating.failed, onToggle: floating.toggle }
                : null
            }
            picture={
              status.phase === "ready"
                ? {
                    autoLevel: autoQuality(),
                    size: () => ({ width: status.canvas.width, height: status.canvas.height }),
                    onResetView: () => status.scene.resetFreeView(),
                  }
                : null
            }
            seat={
              seated
                ? {
                    onCover: (covered) => status.scene.seat.setCovered(covered),
                    onLook: (at) => status.scene.seat.look(at),
                    attention: status.scene.seat.attention,
                    subscribe: status.scene.seat.subscribe,
                  }
                : null
            }
            eyes={
              inside
                ? {
                    onCover: (covered) => status.scene.eyes.setCovered(covered),
                    onFollow: () => status.scene.eyes.look("play"),
                    attention: status.scene.eyes.attention,
                    choice: standIn,
                    subscribe: status.scene.eyes.subscribe,
                  }
                : null
            }
            pictureProblem={pictureProblem}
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
