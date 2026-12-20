import type { BroadcastGraphic, ScoreboardSnapshot } from "@feat/gameplay/broadcast/model/graphics";
import type { BroadcastSnapshot } from "@feat/gameplay/broadcast/model/types";

import {
  Base,
  Bases,
  CompactName,
  Count,
  CountColumn,
  CountLine,
  DataLabel,
  FullName,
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
  ScorebugShell,
  ScoreValue,
  TeamName,
  TeamScoreRow,
  TeamScores,
} from "./Scorebug.styles";
import ScorebugDetails from "./ScorebugDetails";

export interface ScorebugProps {
  /** The snapshot selected by playback. Never substitute live engine state
   * during a presentation, because that would disclose the play's outcome. */
  snapshot: ScoreboardSnapshot;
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

function compactName(name: string) {
  const parts = name.trim().split(/\s+/);
  const last = parts.at(-1) ?? name;
  if (/^\d+$/.test(last)) return parts.slice(-2).join(" ");
  if (/^(?:JR\.?|SR\.?|II|III|IV)$/i.test(last)) return parts.at(-2) ?? last;
  return last;
}

function PlayerLabel({ name }: { name?: string }) {
  if (!name) return <PlayerName>Not available</PlayerName>;
  return (
    <PlayerName title={name}>
      <FullName>{name}</FullName>
      <CompactName aria-hidden="true">{compactName(name)}</CompactName>
    </PlayerName>
  );
}

/** Responsive, accessible scoreboard. No timers, simulation subscriptions,
 * or outcome inference: even fullscreen uses exactly the supplied snapshot. */
function countOf(n: number, noun: "run" | "ball" | "strike" | "out") {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export default function Scorebug({ snapshot, pitcherPitchCount, graphic: context }: ScorebugProps) {
  const graphic = snapshot.liveResult ?? context;
  const batter = snapshot.players.find((player) => player.role === "batter");
  const pitcher = snapshot.players.find((player) => player.role === "pitcher");
  const names = teams.map((team) => teamLabel(snapshot, team));
  const runners = bases.map((base) => {
    const runner = snapshot.players.find(
      (player) => player.role === "runner" && player.base === base,
    );
    const name = runner ? (runner.anonymousRunner ? "Unknown runner" : runner.name) : undefined;
    return {
      base,
      occupied: Boolean(runner),
      name,
      label: `${baseNames[base]} base: ${name ?? "empty"}`,
    };
  });

  const half = snapshot.atBat === 0 ? "Top" : "Bottom";
  const countText = `${countOf(snapshot.balls, "ball")}, ${countOf(snapshot.strikes, "strike")}`;
  const outText = countOf(snapshot.outs, "out");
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
            const name = names[team];
            const score = snapshot.score[team];
            return (
              <TeamScoreRow
                key={team}
                $color={teamColor(snapshot, team)}
                aria-label={`${team === 0 ? "Away" : "Home"}: ${name}, ${countOf(score, "run")}`}
              >
                <TeamName title={name}>
                  <FullName>{name}</FullName>
                  <CompactName aria-hidden="true">
                    {snapshot.teamAbbreviations?.[team] ?? name.slice(0, 3).toUpperCase()}
                  </CompactName>
                </TeamName>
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
              {!snapshot.liveResult && (
                <Count role="group" aria-label={countText}>
                  B {snapshot.balls} · S {snapshot.strikes}
                </Count>
              )}
              <Outs>{outText.toUpperCase()}</Outs>
            </CountLine>
          )}
        </CountColumn>
        {!snapshot.liveResult && (
          <Bases role="list" aria-label="Base occupancy">
            {runners.map((runner) => (
              <Base
                key={runner.base}
                $base={runner.base}
                $occupied={runner.occupied}
                aria-label={runner.label}
                title={runner.label}
              />
            ))}
          </Bases>
        )}
        <ScorebugDetails
          teams={names}
          pitcher={snapshot.gameOver ? undefined : pitcher?.name}
          batter={snapshot.gameOver ? undefined : batter?.name}
          runners={snapshot.gameOver ? [] : occupied}
          graphic={graphic}
        />
      </MainStrip>
      {!snapshot.gameOver && (
        <PlayerStrip
          role="group"
          aria-label={graphic?.nextBatter ? "Upcoming matchup" : "Current matchup"}
        >
          <PlayerInfo
            role="group"
            aria-label={`Pitcher: ${pitcher?.name ?? "Not available"}${showPitches ? `, ${pitchesText}` : ""}`}
          >
            <DataLabel>P</DataLabel>
            <PlayerLabel name={pitcher?.name} />
            {showPitches && <PitchCount>{pitchesText}</PitchCount>}
          </PlayerInfo>
          <PlayerInfo
            role="group"
            aria-label={`${graphic?.nextBatter ? "Next batter" : "Batter"}: ${batter?.name ?? "Not available"}`}
          >
            <DataLabel>{graphic?.nextBatter ? "NEXT" : "BAT"}</DataLabel>
            <PlayerLabel name={batter?.name} />
          </PlayerInfo>
        </PlayerStrip>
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
            {(graphic.summary || graphic.detail) && (
              <GraphicDetail>
                {" · "}
                {[graphic.detail, graphic.summary].filter(Boolean).join(" · ")}
              </GraphicDetail>
            )}
          </div>
        </GraphicStrip>
      )}
    </ScorebugShell>
  );
}
