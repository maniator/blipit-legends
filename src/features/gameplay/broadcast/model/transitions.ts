import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { initialBall } from "./battery";
import { clamp01, distanceXZ } from "./field";
import { sampleBroadcastIdle, sampleBroadcastPlay } from "./movement";
import { postgamePlayers } from "./postgame";
import { changeEnds, introduceHitter, introduceTeams } from "./transitionPlayers";
import type {
  BroadcastFrame,
  BroadcastPlay,
  BroadcastSnapshot,
  FieldTransition,
  FieldTransitionCue,
} from "./types";

const duration = {
  pregame: 4500,
  changeover: 11500,
  "next-batter": 2500,
  "home-run": 4200,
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
  if (play.kind === "shift" || play.kind === "substitution" || play.kind === "other") return;
  const previous = play.before.players.find((p) => p.role === "batter");
  const next = play.after.players.find((p) => p.role === "batter");
  if (previous && next && previous.id !== next.id) return "next-batter";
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
  let recoveryMs = 0;
  if (kind === "next-batter" || kind === "home-run") {
    for (const player of snapshot.players) {
      if (player.role !== "pitcher" && player.role !== "fielder" && player.role !== "catcher")
        continue;
      const previous = source?.players.find((p) => p.team === player.team && p.id === player.id);
      if (previous) {
        const distance = distanceXZ(previous.position, player.position);
        recoveryMs = Math.max(recoveryMs, Math.ceil((distance / 7.5) * 1000));
      }
    }
  }
  return {
    kind,
    snapshot,
    play: play ?? undefined,
    seventhInningStretch,
    extraInnings: snapshot.inning > 9,
    source,
    recoveryMs,
  };
}

export function fieldTransitionDuration(speed: number, transition: FieldTransition | null) {
  if (!transition || !Number.isFinite(speed) || speed < BROADCAST_REALISTIC_PACE_MS) return 0;
  const ms = transition.seventhInningStretch
    ? 18000
    : Math.max(duration[transition.kind], transition.recoveryMs ?? 0);
  return Math.round((ms * speed) / BROADCAST_REALISTIC_PACE_MS);
}

export function fieldTransitionCue(
  { kind, seventhInningStretch }: FieldTransition,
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
      return p < 0.45 ? part("establishing", 0, 0.45) : part("lineup", 0.45);
    case "changeover": {
      const cut = seventhInningStretch ? 0.23 : 0.38;
      const back = seventhInningStretch ? 0.77 : 0.6;
      if (p < cut) return part("leaving", 0, cut);
      if (p < back) return part(seventhInningStretch ? "stretch" : "entertainment", cut, back);
      return part("entering", back);
    }
    case "next-batter":
      return p < 0.25 ? part("leaving", 0, 0.25) : part("entering", 0.25);
    case "home-run":
      return p < 0.5 ? part("celebration", 0, 0.5) : part("entering", 0.5);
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
