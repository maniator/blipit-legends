import { BROADCAST_REALISTIC_PACE_MS, HOME_RUN_EXCHANGE_MS } from "../pacingConstants";
import { initialBall } from "./battery";
import { clamp01 } from "./field";
import { sampleBroadcastIdle, sampleBroadcastPlay } from "./movement";
import { exchangeDuration, introduceHitter } from "./plateExchange";
import { postgamePlayers } from "./postgame";
import { changeEnds, gateDelays, introduceTeams } from "./transitionPlayers";
import type {
  BroadcastFrame,
  BroadcastPlay,
  BroadcastSnapshot,
  FieldTransition,
  FieldTransitionCue,
} from "./types";

const duration = {
  pregame: 12500,
  changeover: 11500,
  "next-batter": 8900,
  "home-run": HOME_RUN_EXCHANGE_MS,
  postgame: 9000,
};

function kindFor(
  snapshot: BroadcastSnapshot,
  play?: BroadcastPlay | null,
): FieldTransition["kind"] | undefined {
  if (!play) {
    if (
      !snapshot.gameOver &&
      snapshot.inning === 1 &&
      snapshot.atBat === 0 &&
      snapshot.pitchKey === 0
    )
      return "pregame";
    return;
  }
  if (play.after.gameOver) return "postgame";
  if (play.halfChanged) return "changeover";
  if (play.kind === "home-run") return "home-run";
  switch (play.kind) {
    case "strikeout":
    case "walk":
    case "single":
    case "double":
    case "triple":
    case "groundout":
    case "flyout":
    case "fielder-choice":
    case "double-play":
      return "next-batter";
  }
}

export function createFieldTransition(
  snapshot: BroadcastSnapshot,
  play?: BroadcastPlay | null,
): FieldTransition | null {
  const kind = kindFor(snapshot, play);
  if (!kind) return null;
  const seventhInningStretch =
    kind === "changeover" &&
    play?.before.inning === 7 &&
    play.before.atBat === 0 &&
    snapshot.inning === 7 &&
    snapshot.atBat === 1;
  const source = play ? sampleBroadcastPlay(play, 1 - 1e-6) : undefined;
  const transition: FieldTransition = {
    kind,
    snapshot,
    play: play ?? undefined,
    seventhInningStretch,
    extraInnings: snapshot.inning > 9,
    source,
  };
  if (kind === "next-batter" || kind === "home-run")
    transition.recoveryMs = exchangeDuration(transition);
  if (kind === "changeover") transition.gateDelays = gateDelays(transition);
  return transition;
}

export function fieldTransitionDuration(speed: number, transition: FieldTransition | null) {
  if (!transition || !Number.isFinite(speed) || speed < BROADCAST_REALISTIC_PACE_MS) return 0;
  const ms = transition.seventhInningStretch
    ? 18000
    : Math.max(duration[transition.kind], transition.recoveryMs ?? 0);
  return Math.round((ms * speed) / BROADCAST_REALISTIC_PACE_MS);
}

export function fieldTransitionCue(
  { kind, seventhInningStretch, play }: FieldTransition,
  progress: number,
): FieldTransitionCue {
  const p = clamp01(progress);
  const part = (phase: FieldTransitionCue["phase"], start = 0, end = 1): FieldTransitionCue => ({
    kind,
    phase,
    progress: clamp01((p - start) / (end - start)),
  });
  switch (kind) {
    case "pregame":
      return p < 0.56 ? part("establishing", 0, 0.56) : part("lineup", 0.56);
    case "changeover": {
      const cut = seventhInningStretch ? 0.23 : 0.38;
      const back = seventhInningStretch ? 0.77 : 0.6;
      if (p < cut) return part("leaving", 0, cut);
      if (p < back) {
        const cue = part(seventhInningStretch ? "stretch" : "entertainment", cut, back);
        if (play) cue.halfIndex = (play.before.inning - 1) * 2 + play.before.atBat;
        return cue;
      }
      return part("entering", back);
    }
    case "next-batter":
      return p < 0.25 ? part("leaving", 0, 0.25) : part("entering", 0.25);
    case "home-run":
      return p < 0.25 ? part("celebration", 0, 0.25) : part("entering", 0.25);
    case "postgame":
      if (p < 0.35) return part("celebration", 0, 0.35);
      return p < 0.8 ? part("handshake", 0.35, 0.8) : part("final", 0.8);
  }
}

export function sampleFieldTransition(
  transition: FieldTransition,
  progress: number,
): BroadcastFrame {
  const { snapshot, kind } = transition;
  const p = clamp01(progress);
  const cue = fieldTransitionCue(transition, p);
  const frame = { phase: "reset" as const, ball: initialBall(snapshot.players), transition: cue };
  if (p === 0 && transition.source) {
    cue.focus = transition.source.players.find((actor) => actor.role === "batter")?.position;
    return { ...frame, players: transition.source.players };
  }
  if (kind === "postgame")
    return { ...frame, players: postgamePlayers(snapshot, cue, transition.source) };
  if (p === 1) return { ...sampleBroadcastIdle(snapshot), transition: cue };
  const players =
    kind === "pregame"
      ? introduceTeams(snapshot, cue)
      : kind === "changeover"
        ? changeEnds(transition, cue, p)
        : introduceHitter(
            transition,
            cue,
            p,
            fieldTransitionDuration(BROADCAST_REALISTIC_PACE_MS, transition) / 1000,
          );
  return { ...frame, players };
}
