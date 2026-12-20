import { pitchName } from "@feat/gameplay/constants/pitchTypes";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { resolveGamePlayer } from "@feat/gameplay/context/rosterSelectors";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";

import { finalSummary, inningSummary, playerOfGame, priorResults } from "./graphicStats";
import { deriveBroadcastPlay } from "./play";
import type { BroadcastPlay, BroadcastSnapshot, FieldTransitionCue } from "./types";

export interface BroadcastGraphic {
  kind: "matchup" | "play" | "substitution" | "inning" | "final";
  label: string;
  title: string;
  detail: string;
  summary?: string;
  team: 0 | 1;
  nextBatter?: boolean;
}

export type ScoreboardSnapshot = BroadcastSnapshot & { liveResult?: BroadcastGraphic };

// Standalone steals animate the battery exchange but carry no pitch
// result. Confirm it from the same pitcher's totals before explaining it.
function stealCount(before: BroadcastSnapshot, after: BroadcastSnapshot) {
  const total =
    before.atBat === after.atBat ? after.pitcherPitchCount : after.completedHalfPitchCount;
  return total !== undefined && total === before.pitcherPitchCount
    ? "Pitch count unchanged"
    : undefined;
}

// A play and its projections are immutable. React reads the replay frame
// as an external store and the stadium uses identity to avoid re-uploading
// a texture. Both need the same object until the next score boundary.
const visibleResults = new WeakMap<BroadcastPlay, ScoreboardSnapshot>();

export function liveScore(play: BroadcastPlay): ScoreboardSnapshot {
  let frame = visibleResults.get(play);
  if (!frame) {
    frame = resultFrame(play);
    visibleResults.set(play, frame);
  }
  return frame;
}

/** Keep the old half and matchup while the play finishes, even on a
 * walk-off. The settled snapshot owns the next batter or final score. */
function resultFrame({
  before,
  after,
  kind,
  contact,
  stealBase,
  forceBase,
}: BroadcastPlay): ScoreboardSnapshot {
  const team = before.atBat;
  const detail = before.players.find((player) => player.role === "batter")?.name ?? "";
  const frame = {
    ...before,
    players: before.players.filter((player) => player.role !== "runner"),
    pitcherPitchCount:
      before.atBat === after.atBat ? after.pitcherPitchCount : after.completedHalfPitchCount,
  };
  if (
    forceBase !== undefined &&
    (kind === "fielder-choice" || kind === "groundout" || kind === "double-play")
  ) {
    const retired = before.players.find((p) => p.role === "runner" && p.base === forceBase - 1);
    const base = forceBase === 1 ? "first" : forceBase === 2 ? "second" : "third";
    return {
      ...frame,
      outs: after.outs,
      players: before.players.filter((p) => p !== retired),
      liveResult: {
        kind: "play",
        team,
        label: after.outs === 1 ? "1 out" : "2 outs",
        title: kind === "double-play" ? "Double play" : "Out at " + base,
        detail: forceBase === 1 ? detail : (retired?.name ?? ""),
      },
    };
  }
  if (kind === "caught-stealing") {
    const runner = before.players.find(
      (p) => p.role === "runner" && p.base === (stealBase ?? 2) - 1,
    );
    return {
      ...frame,
      outs: 3,
      pitcherPitchCount: before.pitcherPitchCount,
      liveResult: {
        kind: "play",
        team,
        label: "Third out",
        title: stealBase === 3 ? "Caught stealing 3rd" : "Caught stealing 2nd",
        detail: runner?.name ?? "",
        summary: stealCount(before, after),
      },
    };
  }
  if (kind === "flyout")
    return {
      ...frame,
      outs: 3,
      liveResult: {
        kind: "play",
        team,
        label: "Third out",
        title: contact === "line" ? "Lineout" : contact === "pop" ? "Popout" : "Flyout",
        detail,
      },
    };
  const runs = after.score[team] - before.score[team];
  return {
    ...frame,
    score: after.score,
    liveResult: {
      kind: "play",
      team,
      label: runs === 4 ? "Grand slam" : "Home run",
      title: runs === 1 ? "1 run scores" : `${runs} runs score`,
      detail,
    },
  };
}

interface GraphicInput {
  snapshot: BroadcastSnapshot;
  state: State;
  event?: SimulationEvent | null;
  reveal?: boolean;
  phase?: FieldTransitionCue;
}

function teamName(snapshot: BroadcastSnapshot, team: 0 | 1) {
  const name = snapshot.teamLabels[team]?.trim();
  return name && !name.startsWith("ct_") ? name : team === 0 ? "Visitors" : "Hosts";
}

function matchup(snapshot: BroadcastSnapshot, state: State): BroadcastGraphic {
  const team = snapshot.atBat;
  const batter = snapshot.players.find((player) => player.role === "batter")!;
  const pitcher = snapshot.players.find((player) => player.role === "pitcher")!;
  const stats = computeBattingStatsFromLogs(
    team,
    state.playLog ?? [],
    state.strikeoutLog ?? [],
    state.outLog ?? [],
  )[batter.id];
  const log = state.pitcherGameLog?.[pitcher.team]?.at(-1);
  const batting = [`Bats ${batter.handedness}`];
  if (stats?.atBats) batting.push(`${stats.hits} for ${stats.atBats}`);
  if (stats?.walks) batting.push(`${stats.walks} BB`);
  if (stats?.rbi) batting.push(`${stats.rbi} RBI`);
  const pitching = [`Throws ${pitcher.handedness}`];
  if (log?.pitcherId === pitcher.id && log.battersFaced > 0)
    pitching.push(`${log.strikeoutsRecorded} K`, `${log.walksAllowed} BB`);
  return {
    kind: "matchup",
    team,
    label: "Matchup",
    title: batting.join(" · "),
    summary: priorResults(stats),
    detail: pitching.join(" · "),
  };
}

function resultTitle({ outcome, before, after }: SimulationEvent, runs: number): string {
  switch (outcome.kind) {
    case "ball":
      return "Ball";
    case "called-strike":
      return "Called strike";
    case "swinging-strike":
      return "Swinging strike";
    case "foul":
      return "Foul ball";
    case "strikeout":
      return outcome.swung ? "Strikeout swinging" : "Strikeout looking";
    case "walk":
      return outcome.intentional ? "Intentional walk" : "Walk";
    case "single":
      return outcome.bunt ? "Bunt single" : "Single";
    case "double":
      return "Double";
    case "triple":
      return "Triple";
    case "home-run":
      return runs === 4 ? "Grand slam" : "Home run";
    case "groundout":
      return outcome.sacrificeBunt ? "Sacrifice bunt" : "Groundout";
    case "flyout":
      if (after.outLog?.length > (before.outLog?.length ?? 0) && after.outLog.at(-1)?.isSacFly)
        return "Sacrifice fly";
      return outcome.contact === "pop"
        ? "Popout"
        : outcome.contact === "line"
          ? "Lineout"
          : "Flyout";
    case "double-play":
      return "Double play";
    case "fielder-choice":
      return "Fielder’s choice";
    case "steal":
      return `Stolen base · ${outcome.targetBase === 2 ? "2nd" : "3rd"}`;
    case "caught-stealing":
      return `Caught stealing ${outcome.targetBase === 2 ? "2nd" : "3rd"}`;
    case "shift":
      return outcome.shifted ? "Defensive shift" : "Standard defense";
    case "substitution":
      return outcome.substitution === "pitcher" ? "Pitching change" : "Lineup change";
  }
}

function finalGraphic(
  snapshot: BroadcastSnapshot,
  { state, walkOff, result }: { state: State; walkOff?: boolean; result?: string },
): BroadcastGraphic {
  const [away, home] = snapshot.score;
  const team = home > away ? 1 : 0;
  const score = `${snapshot.score[team]}–${snapshot.score[1 - team]}`;
  return {
    kind: "final",
    team,
    label: walkOff ? "Final · Walk-off" : "Final",
    title: away === home ? "Tie game" : `${teamName(snapshot, team)} win`,
    detail: result ? `${score} · ${result}` : score,
    summary: finalSummary(state),
  };
}

/** During the play pair the projected participants with their pre-play statistics.
 * Restores deliberately carry no event and therefore no previous result. */
export function selectBroadcastGraphic({
  snapshot,
  state,
  event,
  reveal = true,
  phase,
}: GraphicInput): BroadcastGraphic {
  const projected = snapshot.event;
  const play =
    projected &&
    event?.sequence === projected.sequence &&
    event.after.gameInstanceId === state.gameInstanceId
      ? deriveBroadcastPlay(projected.before, snapshot)
      : null;
  if (!play && phase?.kind === "pregame" && !snapshot.gameOver && snapshot.pitchKey === 0)
    return {
      kind: "matchup",
      team: 1,
      label: "Pregame",
      title: teamName(snapshot, 0),
      detail: `at ${teamName(snapshot, 1)}`,
    };
  if (!play || !event)
    return snapshot.gameOver ? finalGraphic(snapshot, { state }) : matchup(snapshot, state);
  const { before, after, pitchType } = play;
  if (!reveal) return matchup(before, event.before);

  const { outcome } = event;
  const team = before.atBat;
  const runs = after.score[team] - before.score[team];
  const title = resultTitle(event, runs);
  if (
    after.gameOver &&
    phase?.kind === "postgame" &&
    (phase.phase === "handshake" || phase.phase === "final") &&
    after.score[0] !== after.score[1]
  ) {
    const winner = after.score[1] > after.score[0] ? 1 : 0;
    const star = playerOfGame(event.after, winner);
    if (star)
      return {
        kind: "final",
        team: winner,
        label: "Player of the game",
        title: star.name,
        detail: star.line,
      };
  }
  if (after.gameOver)
    return finalGraphic(after, { state: event.after, walkOff: play.walkOff, result: title });
  if (play.halfChanged) {
    if (
      phase?.phase === "stretch" &&
      before.inning === 7 &&
      before.atBat === 0 &&
      after.inning === 7 &&
      after.atBat === 1
    )
      return {
        kind: "inning",
        team: 1,
        label: "Mid 7",
        title: "Seventh-inning stretch",
        detail: `${teamName(after, 1)} due up`,
      };
    if (phase?.phase === "entertainment" && after.inning > 9)
      return {
        kind: "inning",
        team: after.atBat,
        label: "Extra innings",
        title: `${after.atBat === 0 ? "Top" : "Bottom"} of inning ${after.inning}`,
        detail: `${teamName(after, after.atBat)} due up`,
      };
    if (phase?.phase === "entering") return matchup(after, event.after);
    const runner = after.inning > 9 && event.after.baseLayout?.[1] ? " · Runner on 2nd" : "";
    return {
      kind: "inning",
      team: after.atBat,
      label: `${team === 0 ? "Mid" : "End"} ${before.inning}`,
      title,
      summary: inningSummary(event.after, { team, inning: before.inning }),
      detail: `${teamName(after, after.atBat)} due up${runner}`,
    };
  }
  if (outcome.kind === "substitution") {
    const name = (side: "before" | "after", id: string) =>
      play[side].players.find((p) => p.id === id && p.team === outcome.team)?.name ??
      resolveGamePlayer(event[side], outcome.team, id).name ??
      "Player";
    return {
      kind: "substitution",
      team: outcome.team,
      label:
        play.substitutionRole === "runner"
          ? "Pinch runner"
          : play.substitutionRole === "batter"
            ? "Pinch hitter"
            : play.substitutionRole === "defense"
              ? "Defensive change"
              : title,
      title: name("after", outcome.playerInId),
      detail: `Replaces ${name("before", outcome.playerOutId)}`,
    };
  }
  if (phase?.phase === "entering" && (phase.kind === "next-batter" || phase.kind === "home-run"))
    return matchup(after, event.after);
  if (outcome.kind === "shift") {
    const defense = team === 0 ? 1 : 0;
    return {
      kind: "play",
      team: defense,
      label: "Defense",
      title,
      detail: teamName(before, defense),
    };
  }
  if ("targetBase" in outcome) {
    const runner = before.players.find(
      (p) => p.role === "runner" && p.base === outcome.targetBase - 1,
    );
    return {
      kind: "play",
      team,
      label: "On the bases",
      title,
      detail: runner && !runner.anonymousRunner ? runner.name : teamName(before, team),
      summary: stealCount(before, after),
    };
  }
  const batter = before.players.find((p) => p.role === "batter")!;
  const label =
    runs === 1
      ? "1 run scores"
      : runs > 1
        ? `${runs} runs score`
        : "contact" in outcome
          ? "In play"
          : "At bat";
  return {
    kind: "play",
    team,
    label,
    title,
    detail: pitchType ? `${batter.name} · ${pitchName(pitchType)}` : batter.name,
    nextBatter: after.players.some((player) => player.role === "batter" && player.id !== batter.id),
  };
}
