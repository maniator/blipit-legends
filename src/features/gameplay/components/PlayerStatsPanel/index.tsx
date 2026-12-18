/// <reference types="vite/client" />
import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { useGameContext } from "@feat/gameplay/context/index";
import {
  resolveGameLineup,
  resolveGamePlayer,
  resolveGameSlotPosition,
} from "@feat/gameplay/context/rosterSelectors";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { appLog } from "@shared/utils/logger";
import {
  computeBattingStatsFromLogs,
  emptyBatterStat,
} from "@shared/utils/stats/computeBattingStatsFromLogs";

import PlayerDetails, { type BatterStat } from "./PlayerDetails";
import {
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

const PlayerStatsPanel: React.FunctionComponent<{
  activeTeam?: 0 | 1;
  presentationState?: State;
}> = ({ activeTeam = 0, presentationState }) => {
  const authoritative = useGameContext();
  const context = presentationState ?? authoritative;
  const { playLog, strikeoutLog, outLog, teams, gameInstanceId } = context;
  const teamDoc = useTeamWithRoster(teams[activeTeam]);
  const [collapsed, setCollapsed] = React.useState(false);
  const [selectedSlot, setSelectedSlot] = React.useState<number | null>(null);
  const [statsMode, setStatsMode] = React.useState<"game" | "career">("game");
  const [persistedCareerStats, setPersistedCareerStats] = React.useState<
    Record<string, BatterStat>
  >({});
  const teamDisplayName = teamDoc ? customTeamToDisplayName(teamDoc) : "";

  React.useEffect(() => {
    setSelectedSlot(null);
  }, [activeTeam]);

  const gameStats = computeBattingStatsFromLogs(activeTeam, playLog, strikeoutLog, outLog);
  warnBattingStatsInvariant(gameStats, activeTeam, teamDisplayName);

  // Use the same authoritative lineup selector as the renderer.
  const lineupIds = React.useMemo(
    () =>
      resolveGameLineup(
        { teams, lineupOrder: context.lineupOrder },
        activeTeam,
        (teamDoc?.roster.lineup ?? []).map((player) => player.id),
      ),
    [teams, context.lineupOrder, activeTeam, teamDoc],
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
    GameHistoryStore.getCareerStats(playerKeys, { excludeGameId: gameInstanceId ?? undefined })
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
  }, [statsMode, lineupIds, gameInstanceId]);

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

  const showStats = (mode: "game" | "career") => {
    setStatsMode(mode);
    setCollapsed(false);
  };

  const handleRowSelect = (slot: number) => {
    setSelectedSlot((prev) => (prev === slot ? null : slot));
  };

  const handleRowKeyDown = (e: React.KeyboardEvent, slot: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleRowSelect(slot);
    }
  };

  // The assigned defensive slot is retained after a substitution. Names and
  // positions use shared metadata resolution for the same stable player IDs.
  const slotNames = lineupIds
    .slice(0, 9)
    .map(
      (id, index) =>
        resolveGamePlayer(context, activeTeam, id, teamDoc).name ?? `Batter ${index + 1}`,
    );
  const slotPositions = lineupIds
    .slice(0, 9)
    .map((id, index) => resolveGameSlotPosition(context, activeTeam, index, teamDoc, id) ?? "");

  // Look up stats for a slot by player ID. Always returns a defined BatterStat.
  const getSlotStats = React.useCallback(
    (slotNum: number): BatterStat => {
      const playerId = lineupIds[slotNum - 1];
      return (playerId ? stats[playerId] : undefined) ?? emptyBatterStat();
    },
    [stats, lineupIds],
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
            onClick={() => showStats("game")}
            aria-label="Show this game stats"
            aria-pressed={statsMode === "game"}
            data-testid="stats-mode-game"
          >
            This game
          </ModeToggle>
          <ModeToggle
            $active={statsMode === "career"}
            onClick={() => showStats("career")}
            aria-label="Show career stats"
            aria-pressed={statsMode === "career"}
            data-testid="stats-mode-career"
          >
            Career
          </ModeToggle>
          <PanelToggle
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand batting stats" : "Collapse batting stats"}
          >
            {collapsed ? "▶ show" : "▼ hide"}
          </PanelToggle>
        </span>
      </PanelHeadingRow>
      {!collapsed && (
        <>
          <StatsTable
            aria-label={statsMode === "career" ? "Career batting stats" : "Batting stats this game"}
            data-testid="batting-stats-table"
          >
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
                  <StatsTableTr
                    key={num}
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
                    <StatsTableTd>{slotNames[num - 1] ?? num}</StatsTableTd>
                    <StatsTableTd>{slotPositions[num - 1] || "–"}</StatsTableTd>
                    <StatsTableTd $highlight={s.atBats > 0}>{s.atBats || "–"}</StatsTableTd>
                    <StatsTableTd $highlight={s.hits > 0}>{s.hits || "–"}</StatsTableTd>
                    <StatsTableTd $highlight={s.walks > 0}>{s.walks || "–"}</StatsTableTd>
                    <StatsTableTd $highlight={s.strikeouts > 0}>{s.strikeouts || "–"}</StatsTableTd>
                    <StatsTableTd $highlight={s.rbi > 0}>{s.rbi || "–"}</StatsTableTd>
                  </StatsTableTr>
                );
              })}
            </tbody>
          </StatsTable>
          <PlayerDetails
            statsMode={statsMode}
            slot={selectedSlot}
            name={selectedName}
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
