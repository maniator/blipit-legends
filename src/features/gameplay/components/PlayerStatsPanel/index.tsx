/// <reference types="vite/client" />
import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { useGameContext } from "@feat/gameplay/context/index";
import ShirtNumber from "@shared/components/ShirtNumber";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { appLog } from "@shared/utils/logger";
import {
  computeBattingStatsFromLogs,
  emptyBatterStat,
} from "@shared/utils/stats/computeBattingStatsFromLogs";
import { errorsLine } from "@shared/utils/stats/errorsLine";
import { NO_SHIRT_NUMBERS, teamShirtNumbers } from "@shared/utils/teamShirtNumbers";

import { SrOnly } from "../LineScore/styles";
import PlayerDetails, { type BatterStat } from "./PlayerDetails";
import {
  ErrorsNote,
  ModeToggle,
  PanelHeadingRow,
  PanelToggle,
  StatsTable,
  StatsTableTd,
  StatsTableTh,
  StatsTableTr,
} from "./styles";

/**
 * RBI rule (simplified simulator):
 *   - hits (single/double/triple/homerun) and walks: rbi = runsScored on the play
 *   - sac bunt and fielder's choice: not credited with RBI (resolved via outLog)
 *   - older saves without an explicit rbi field are backfilled from runs at
 *     restore time (`restore_game`); stat aggregation falls back to 0 via
 *     `entry.rbi ?? 0` only for entries that are still absent after backfill
 */

/**
 * Dev-mode invariant: verify that K ≤ AB for each player's stat record.
 *
 * Note: the previous slot-ordering invariant (slot N must have ≥ PAs as slot N+1)
 * no longer applies once we track stats by player ID — after a substitution the
 * replaced player's ID is no longer in any active slot, so slot-order PA checks
 * would produce false positives.
 *
 * Only runs when import.meta.env.DEV is true; completely dead-code-eliminated
 * in production builds.
 */
const warnBattingStatsInvariant = (
  stats: Record<string, BatterStat>,
  team: 0 | 1,
  teamName: string,
): void => {
  if (!import.meta.env.DEV) return;
  for (const [key, s] of Object.entries(stats)) {
    if (s.strikeouts > s.atBats) {
      appLog.warn(
        `[BattingStats] IMPOSSIBLE: key=${key} team=${team} (${teamName}) ` +
          `K=${s.strikeouts} > AB=${s.atBats}`,
      );
    }
  }
};

const StatCells: React.FunctionComponent<{ stats: BatterStat }> = ({ stats }) => (
  <>
    <StatsTableTd $highlight={stats.atBats > 0}>{stats.atBats || "–"}</StatsTableTd>
    <StatsTableTd $highlight={stats.hits > 0}>{stats.hits || "–"}</StatsTableTd>
    <StatsTableTd $highlight={stats.walks > 0}>{stats.walks || "–"}</StatsTableTd>
    <StatsTableTd $highlight={stats.strikeouts > 0}>{stats.strikeouts || "–"}</StatsTableTd>
    <StatsTableTd $highlight={stats.rbi > 0}>{stats.rbi || "–"}</StatsTableTd>
  </>
);

const PlayerStatsPanel: React.FunctionComponent<{ activeTeam?: 0 | 1 }> = ({ activeTeam = 0 }) => {
  const {
    playLog,
    strikeoutLog,
    outLog,
    teams,
    lineupOrder,
    playerOverrides,
    lineupPositions,
    gameInstanceId,
    countsAs,
    slotHistory,
    errorLog,
  } = useGameContext();
  const teamDoc = useTeamWithRoster(teams[activeTeam]);
  const [collapsed, setCollapsed] = React.useState(false);
  const [selectedSlot, setSelectedSlot] = React.useState<number | null>(null);
  const [statsMode, setStatsMode] = React.useState<"game" | "career">("game");
  const [persistedCareerStats, setPersistedCareerStats] = React.useState<
    Record<string, BatterStat>
  >({});
  const numbers = React.useMemo(
    () => (teamDoc ? teamShirtNumbers(teamDoc) : NO_SHIRT_NUMBERS),
    [teamDoc],
  );
  const teamDisplayName = teamDoc ? customTeamToDisplayName(teamDoc) : "";

  React.useEffect(() => {
    setSelectedSlot(null);
  }, [activeTeam]);

  const gameStats = computeBattingStatsFromLogs(activeTeam, playLog, strikeoutLog, outLog);
  warnBattingStatsInvariant(gameStats, activeTeam, teamDisplayName);

  // Build the lineup ID list — always sourced from lineupOrder in v1 (populated at game-start).
  // Falls back to the teamDoc roster order if lineupOrder isn't populated yet.
  const lineupIds = React.useMemo(
    () =>
      lineupOrder[activeTeam].length > 0
        ? lineupOrder[activeTeam]
        : (teamDoc?.roster.lineup ?? []).map((p) => p.id),
    [lineupOrder, activeTeam, teamDoc],
  );

  // Fetch persisted career stats (from previously COMPLETED games, NOT the current game)
  // whenever the mode switches to "career" or the team/lineup changes.
  // The current game's stats are merged on top (see `stats` below) so the Career view
  // updates live during gameplay — not just after a FINAL commit.
  React.useEffect(() => {
    if (statsMode !== "career") return;
    let cancelled = false;

    // In v1 all players have stable PlayerRecord.id values — use them directly as career keys.
    const playerKeys = lineupIds.slice(0, 9);

    // Exclude the current game so that live gameStats can always be merged on top
    // without double-counting after game-over commit finishes writing to DB.
    GameHistoryStore.getCareerStats(playerKeys, {
      excludeGameId: countsAs ?? gameInstanceId ?? undefined,
    })
      .then((results) => {
        if (cancelled) return;
        const byPlayerId: Record<string, BatterStat> = {};
        playerKeys.forEach((id) => {
          if (results[id]) byPlayerId[id] = results[id] as BatterStat;
        });
        setPersistedCareerStats(byPlayerId);
      })
      .catch((err) => {
        if (cancelled) return;
        appLog.error("PlayerStatsPanel: failed to load career stats", err);
      });
    return () => {
      cancelled = true;
    };
  }, [statsMode, lineupIds, countsAs, gameInstanceId]);

  // Career mode = persisted history (prior completed games) + current game so far.
  // This updates live during gameplay (gameStats re-computes on every playLog change)
  // while only writing to DB once at FINAL.
  const careerStats = React.useMemo((): Record<string, BatterStat> => {
    if (statsMode !== "career") return {};
    const merged: Record<string, BatterStat> = { ...persistedCareerStats };
    for (const [playerId, cur] of Object.entries(gameStats)) {
      const prev = merged[playerId];
      if (!prev) {
        merged[playerId] = { ...cur };
      } else {
        merged[playerId] = {
          atBats: prev.atBats + cur.atBats,
          hits: prev.hits + cur.hits,
          walks: prev.walks + cur.walks,
          strikeouts: prev.strikeouts + cur.strikeouts,
          rbi: prev.rbi + cur.rbi,
          singles: prev.singles + cur.singles,
          doubles: prev.doubles + cur.doubles,
          triples: prev.triples + cur.triples,
          homers: prev.homers + cur.homers,
          sacFlies: (prev.sacFlies ?? 0) + (cur.sacFlies ?? 0),
        };
      }
    }
    return merged;
  }, [statsMode, persistedCareerStats, gameStats]);

  const stats = statsMode === "career" ? careerStats : gameStats;

  const handleRowSelect = (slot: number) => {
    setSelectedSlot((prev) => (prev === slot ? null : slot));
  };

  const handleRowKeyDown = (e: React.KeyboardEvent, slot: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleRowSelect(slot);
    }
  };

  // Build slot→name map — names come from playerOverrides (set at game-start from PlayerRecord.name).
  const slotNames = React.useMemo(() => {
    const overrides = playerOverrides[activeTeam];
    return lineupIds.slice(0, 9).map((id, idx) => {
      const nickname = overrides[id]?.nickname?.trim();
      return nickname || `Batter ${idx + 1}`;
    });
  }, [activeTeam, lineupIds, playerOverrides]);

  // Build slot→position map for the active team.
  // lineupPositions holds the in-game defensive slot assignment set at game-start
  // (which stays fixed on substitution, preventing duplicate positions after a sub).
  // Falls back to per-player natural positions for stock teams / older saves where
  // lineupPositions is empty.
  const slotPositions = React.useMemo(() => {
    const storedPositions = lineupPositions[activeTeam];
    if (storedPositions.length > 0) {
      return storedPositions.slice(0, 9);
    }
    // Fallback: derive positions from the team doc (already fetched by useTeamWithRoster).
    const all = [...(teamDoc?.roster.lineup ?? []), ...(teamDoc?.roster.bench ?? [])];
    const customPositions = new Map(all.map((p) => [p.id, p.position ?? ""]));

    return lineupIds.slice(0, 9).map((id) => customPositions.get(id) ?? "");
  }, [lineupPositions, activeTeam, lineupIds, teamDoc]);

  // Look up stats for a slot by player ID. Always returns a defined BatterStat.
  const getSlotStats = React.useCallback(
    (slotNum: number): BatterStat => {
      const playerId = lineupIds[slotNum - 1];
      return (playerId ? stats[playerId] : undefined) ?? emptyBatterStat();
    },
    [stats, lineupIds],
  );

  /** Hitters who left the game keep their line, under whoever has the slot now. */
  const formerHitters = (slotNum: number): string[] =>
    statsMode === "game"
      ? (slotHistory?.[activeTeam][slotNum - 1] ?? []).filter((id) => id !== lineupIds[slotNum - 1])
      : [];

  const errors = errorsLine(
    errorLog
      .filter(({ team }) => team === activeTeam)
      .map(({ playerId, position }) => ({
        playerId,
        name: playerOverrides[activeTeam][playerId]?.nickname?.trim() || position,
      })),
  );

  const selectedStats = selectedSlot != null ? getSlotStats(selectedSlot) : null;
  const selectedName =
    selectedSlot != null ? slotNames[selectedSlot - 1] || `Batter ${selectedSlot}` : "";
  const selectedPosition = selectedSlot != null ? (slotPositions[selectedSlot - 1] ?? "") : "";

  return (
    <div data-testid="player-stats-panel">
      <PanelHeadingRow>
        <span>Batting Stats</span>
        <span>
          <ModeToggle
            $active={statsMode === "game"}
            onClick={() => setStatsMode("game")}
            aria-label="Show this game stats"
            aria-pressed={statsMode === "game"}
            data-testid="stats-mode-game"
          >
            This game
          </ModeToggle>
          <ModeToggle
            $active={statsMode === "career"}
            onClick={() => setStatsMode("career")}
            aria-label="Show career stats"
            aria-pressed={statsMode === "career"}
            data-testid="stats-mode-career"
          >
            Career
          </ModeToggle>
          <PanelToggle
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Show batting stats" : "Hide batting stats"}
          >
            {collapsed ? "▶ show" : "▼ hide"}
          </PanelToggle>
        </span>
      </PanelHeadingRow>
      {!collapsed && (
        <>
          <StatsTable data-testid="batting-stats-table">
            <thead>
              <tr>
                <StatsTableTh>#</StatsTableTh>
                <StatsTableTh>Pos</StatsTableTh>
                <StatsTableTh>AB</StatsTableTh>
                <StatsTableTh>H</StatsTableTh>
                <StatsTableTh>BB</StatsTableTh>
                <StatsTableTh>K</StatsTableTh>
                <StatsTableTh>RBI</StatsTableTh>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 9 }, (_, i) => i + 1).map((num) => {
                const s = getSlotStats(num);
                return (
                  <React.Fragment key={num}>
                    <StatsTableTr
                      $selected={selectedSlot === num}
                      onClick={() => handleRowSelect(num)}
                      onKeyDown={(e: React.KeyboardEvent<HTMLTableRowElement>) =>
                        handleRowKeyDown(e, num)
                      }
                      tabIndex={0}
                      role="row"
                      aria-selected={selectedSlot === num}
                      data-testid={`batter-row-${num}`}
                    >
                      <StatsTableTd>
                        <ShirtNumber value={numbers.get(lineupIds[num - 1])} />
                        {slotNames[num - 1] ?? num}
                      </StatsTableTd>
                      <StatsTableTd>{slotPositions[num - 1] || "–"}</StatsTableTd>
                      <StatCells stats={s} />
                    </StatsTableTr>
                    {formerHitters(num).map((id) => (
                      <StatsTableTr key={id} data-testid={`former-batter-row-${num}`}>
                        <StatsTableTd>
                          <ShirtNumber value={numbers.get(id)} />
                          {playerOverrides[activeTeam][id]?.nickname?.trim() || `Batter ${num}`}
                        </StatsTableTd>
                        <StatsTableTd>{slotPositions[num - 1] || "–"}</StatsTableTd>
                        <StatCells stats={gameStats[id] ?? emptyBatterStat()} />
                      </StatsTableTr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </StatsTable>
          {statsMode === "game" && errors && (
            <ErrorsNote data-testid="errors-note">
              <strong aria-hidden="true">E:</strong>
              <SrOnly>Errors:</SrOnly> {errors}
            </ErrorsNote>
          )}
          <PlayerDetails
            slot={selectedSlot}
            name={selectedName}
            shirtNumber={
              selectedSlot == null ? undefined : numbers.get(lineupIds[selectedSlot - 1])
            }
            teamName={teamDisplayName}
            position={selectedPosition}
            stats={selectedStats}
            onClear={() => setSelectedSlot(null)}
          />
        </>
      )}
    </div>
  );
};

export default PlayerStatsPanel;
