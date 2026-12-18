import type { BroadcastGraphic } from "@feat/gameplay/broadcast/model/graphics";
import type { BroadcastSnapshot } from "@feat/gameplay/broadcast/model/types";

import {
  Base,
  Bases,
  Count,
  CountColumn,
  CountLine,
  DataLabel,
  GraphicDetail,
  GraphicLabel,
  GraphicStrip,
  GraphicTitle,
  InningLabel,
  MainStrip,
  Outs,
  PitchCount,
  PlayerInfo,
  PlayerName,
  PlayerStrip,
  RunnerCompactName,
  RunnerFullName,
  RunnerInfo,
  RunnerStrip,
  ScorebugShell,
  ScoreValue,
  TeamName,
  TeamScoreRow,
  TeamScores,
} from "./Scorebug.styles";

export interface ScorebugProps {
  /** The snapshot selected by playback. Never substitute live engine state
   * during a presentation, because that would disclose the play's outcome. */
  snapshot: BroadcastSnapshot;
  /** Pitcher's own count at the selected snapshot, if known. */
  pitcherPitchCount?: number;
  /** Already selected with the same pre/post snapshot and reveal state. */
  graphic?: BroadcastGraphic;
}

const teams = [0, 1] as const;
const bases = [1, 2, 3] as const;
const baseNames = ["", "First", "Second", "Third"];

/** Colors from the presentation model are decorative stripes, never the
 * sole indication of which team is batting or whether a base is occupied. */
function teamColor(snapshot: BroadcastSnapshot, side: 0 | 1) {
  const color = snapshot.players.find(
    (player) => player.team === side && player.role !== "umpire",
  )?.color;
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
}

function teamLabel(snapshot: BroadcastSnapshot, team: 0 | 1) {
  const label = snapshot.teamLabels[team]?.trim();
  return label && !/^(?:ct_|custom:)/i.test(label) ? label : team === 0 ? "Away team" : "Home team";
}

function compactRunnerName(name: string) {
  if (name === "Unknown runner") return "Unknown";
  const parts = name.trim().split(/\s+/);
  const last = parts.at(-1) ?? name;
  if (/^\d+$/.test(last)) return parts.slice(-2).join(" ");
  if (/^(?:JR\.?|SR\.?|II|III|IV)$/i.test(last)) return parts.at(-2) ?? last;
  return last;
}

/** Responsive, accessible overlay. No timers, simulation subscriptions,
 * or outcome inference: even fullscreen uses exactly the supplied snapshot. */
export default function Scorebug({ snapshot, pitcherPitchCount, graphic }: ScorebugProps) {
  const batter = snapshot.players.find((player) => player.role === "batter");
  const pitcher = snapshot.players.find((player) => player.role === "pitcher");
  const runners = bases.map((base) => {
    const runner = snapshot.players.find(
      (player) => player.role === "runner" && player.base === base,
    );
    return {
      base,
      occupied: Boolean(runner),
      name: runner ? (runner.anonymousRunner ? "Unknown runner" : runner.name) : undefined,
    };
  });

  const half = snapshot.atBat === 0 ? "Top" : "Bottom";
  const countText = `${snapshot.balls} balls, ${snapshot.strikes} strikes`;
  const outText = `${snapshot.outs} ${snapshot.outs === 1 ? "out" : "outs"}`;
  const showPitches =
    typeof pitcherPitchCount === "number" &&
    Number.isFinite(pitcherPitchCount) &&
    pitcherPitchCount >= 0;
  const pitchesText = showPitches
    ? `${pitcherPitchCount} ${pitcherPitchCount === 1 ? "pitch" : "pitches"}`
    : "";
  const occupied = runners.filter((runner) => runner.occupied);

  return (
    <ScorebugShell aria-label="Broadcast scoreboard" data-testid="broadcast-scorebug">
      <MainStrip>
        <TeamScores role="list" aria-label="Team scores">
          {teams.map((team) => {
            const name = teamLabel(snapshot, team);
            const score = snapshot.score[team];
            return (
              <TeamScoreRow
                key={team}
                $color={teamColor(snapshot, team)}
                aria-label={`${team === 0 ? "Away" : "Home"}: ${name}, ${score} runs`}
              >
                <TeamName title={name}>{name}</TeamName>
                <ScoreValue>{score}</ScoreValue>
              </TeamScoreRow>
            );
          })}
        </TeamScores>
        <CountColumn>
          <InningLabel
            role="group"
            aria-label={snapshot.gameOver ? "Final" : `${half} of inning ${snapshot.inning}`}
          >
            {snapshot.gameOver
              ? "FINAL"
              : `${snapshot.atBat === 0 ? "▲" : "▼"} ${half === "Top" ? "TOP" : "BOT"} ${snapshot.inning}`}
          </InningLabel>
          {!snapshot.gameOver && (
            <CountLine>
              <Count role="group" aria-label={countText}>
                B {snapshot.balls} · S {snapshot.strikes}
              </Count>
              <Outs>{outText.toUpperCase()}</Outs>
            </CountLine>
          )}
        </CountColumn>
        <Bases role="list" aria-label="Base occupancy">
          {runners.map((runner) => {
            const label = `${baseNames[runner.base]} base: ${runner.name ?? "empty"}`;
            return (
              <Base
                key={runner.base}
                $base={runner.base}
                $occupied={runner.occupied}
                aria-label={label}
                title={label}
              />
            );
          })}
        </Bases>
      </MainStrip>
      {!snapshot.gameOver && (
        <PlayerStrip role="group" aria-label="Current matchup">
          <PlayerInfo
            role="group"
            aria-label={`Pitcher: ${pitcher?.name ?? "Not available"}${showPitches ? `, ${pitchesText}` : ""}`}
          >
            <DataLabel>P</DataLabel>
            <PlayerName title={pitcher?.name}>{pitcher?.name ?? "Not available"}</PlayerName>
            {showPitches && <PitchCount>{pitchesText}</PitchCount>}
          </PlayerInfo>
          <PlayerInfo role="group" aria-label={`Batter: ${batter?.name ?? "Not available"}`}>
            <DataLabel>BAT</DataLabel>
            <PlayerName title={batter?.name}>{batter?.name ?? "Not available"}</PlayerName>
          </PlayerInfo>
        </PlayerStrip>
      )}
      {occupied.length > 0 && !snapshot.gameOver && (
        <RunnerStrip role="list" aria-label="Baserunners" $count={occupied.length}>
          {occupied.map((runner) => (
            <RunnerInfo
              key={runner.base}
              aria-label={`${baseNames[runner.base]} base: ${runner.name}`}
            >
              <DataLabel>{runner.base}B</DataLabel>
              <PlayerName title={runner.name}>
                <RunnerFullName $compact={occupied.length === 3}>{runner.name}</RunnerFullName>
                {occupied.length === 3 && runner.name && (
                  <RunnerCompactName aria-hidden="true">
                    {compactRunnerName(runner.name)}
                  </RunnerCompactName>
                )}
              </PlayerName>
            </RunnerInfo>
          ))}
        </RunnerStrip>
      )}
      {graphic && (
        <GraphicStrip
          $color={teamColor(snapshot, graphic.team)}
          role="group"
          aria-label="Contextual broadcast graphic"
          data-graphic-kind={graphic.kind}
        >
          <GraphicLabel>{graphic.label}</GraphicLabel>
          <div>
            <GraphicTitle>{graphic.title}</GraphicTitle>
            {graphic.detail && (
              <GraphicDetail>
                {" · "}
                {graphic.detail}
              </GraphicDetail>
            )}
          </div>
        </GraphicStrip>
      )}
    </ScorebugShell>
  );
}
