/**
 * usePlayerCareerData — data-loading hook for PlayerCareerPage.
 *
 * Fetches batting/pitching game rows and derives the prev/next roster navigation keys from the :teamId URL parameter
 * (route: /stats/:teamId/players/:playerId).
 */
import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { computeERA, computeWHIP } from "@feat/careerStats/utils/computePitcherGameStats";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { teamShirtNumbers } from "@shared/utils/teamShirtNumbers";
import { useNavigate, useParams } from "react-router";

import type { BatterGameStatRecord, PitcherGameStatRecord, TeamPlayer } from "@storage/types";

// ─── Formatters ──────────────────────────────────────────────────────────────

/** Formats batting average: H/AB to 3 decimal places, or ".---" when AB=0. */
export function formatAVG(hits: number, atBats: number): string {
  if (atBats === 0) return ".---";
  const avg = hits / atBats;
  return avg.toFixed(3).replace(/^0/, "");
}

/** Formats ERA: "0.00" or "—" when 0 IP. */
export function formatERA(earnedRuns: number, outsPitched: number): string {
  const era = computeERA(earnedRuns, outsPitched);
  if (era === null) return "—";
  return era.toFixed(2);
}

/** Formats WHIP: "0.00" or "—" when 0 IP. */
export function formatWHIP(walksAllowed: number, hitsAllowed: number, outsPitched: number): string {
  const whip = computeWHIP(walksAllowed, hitsAllowed, outsPitched);
  if (whip === null) return "—";
  return whip.toFixed(2);
}

/** Formats a createdAt timestamp as a short date string (YYYY-MM-DD). */
export function formatDate(createdAt: number): string {
  return new Date(createdAt).toISOString().slice(0, 10);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/** Every stored game line of one player, oldest first. */
export function usePlayerGameRows(playerId: string | undefined) {
  const [loading, setLoading] = React.useState(true);
  const [battingRows, setBattingRows] = React.useState<BatterGameStatRecord[]>([]);
  const [pitchingRows, setPitchingRows] = React.useState<PitcherGameStatRecord[]>([]);

  React.useEffect(() => {
    if (!playerId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    async function loadData() {
      try {
        const [batting, pitching] = await Promise.all([
          GameHistoryStore.getPlayerCareerBatting(playerId!),
          GameHistoryStore.getPlayerCareerPitching(playerId!),
        ]);
        if (cancelled) return;
        setBattingRows(batting);
        setPitchingRows(pitching);
      } catch {
        if (!cancelled) {
          setBattingRows([]);
          setPitchingRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadData();
    return () => {
      cancelled = true;
    };
  }, [playerId]);

  return { loading, battingRows, pitchingRows };
}

export function usePlayerCareerData(playerId: string | undefined) {
  const navigate = useNavigate();
  const { teamId } = useParams<{ teamId?: string }>();

  // Fetch the team doc directly from DB by its ID — no array scan needed.
  const teamDoc = useTeamWithRoster(teamId || undefined);

  const { loading, battingRows, pitchingRows } = usePlayerGameRows(playerId);

  // Build the ordered list of player keys from the team's roster for prev/next nav.
  const rosterPlayerKeys = React.useMemo<string[]>(() => {
    if (!teamDoc) return [];
    const allPlayers = [
      ...(teamDoc.roster.lineup ?? []),
      ...(teamDoc.roster.bench ?? []),
      ...(teamDoc.roster.pitchers ?? []),
    ];
    const seen = new Set<string>();
    const keys: string[] = [];
    for (const p of allPlayers as TeamPlayer[]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        keys.push(p.id);
      }
    }
    return keys;
  }, [teamDoc]);

  const currentIdx = rosterPlayerKeys.indexOf(playerId ?? "");
  const prevKey = currentIdx > 0 ? rosterPlayerKeys[currentIdx - 1] : null;
  const nextKey =
    currentIdx >= 0 && currentIdx < rosterPlayerKeys.length - 1
      ? rosterPlayerKeys[currentIdx + 1]
      : null;

  const navigateToPlayer = React.useCallback(
    (id: string) => {
      if (teamId) {
        navigate(`/stats/${encodeURIComponent(teamId)}/players/${encodeURIComponent(id)}`);
        return;
      }
      navigate(`/stats/players/${encodeURIComponent(id)}`);
    },
    [navigate, teamId],
  );

  const playerName = React.useMemo<string>(() => {
    if (battingRows.length > 0) return battingRows[battingRows.length - 1].nameAtGameTime;
    if (pitchingRows.length > 0) return pitchingRows[pitchingRows.length - 1].nameAtGameTime;
    // No game history yet — look up the player's name directly from the DB-fetched team doc.
    if (playerId && teamDoc) {
      const allPlayers = [
        ...(teamDoc.roster.lineup ?? []),
        ...(teamDoc.roster.bench ?? []),
        ...(teamDoc.roster.pitchers ?? []),
      ] as TeamPlayer[];
      const player = allPlayers.find((p) => p.id === playerId);
      if (player?.name) return player.name;
    }
    return "Unknown Player";
  }, [battingRows, pitchingRows, playerId, teamDoc]);

  const shirtNumber = React.useMemo(
    () => (playerId && teamDoc ? teamShirtNumbers(teamDoc).get(playerId) : undefined),
    [playerId, teamDoc],
  );

  /**
   * The player's declared role from the team roster, if known.
   * Used to determine which stat tabs to show when no game history exists yet.
   */
  const rosterRole = React.useMemo<TeamPlayer["role"] | null>(() => {
    if (!playerId || !teamDoc) return null;
    const allPlayers = [
      ...(teamDoc.roster.lineup ?? []),
      ...(teamDoc.roster.bench ?? []),
      ...(teamDoc.roster.pitchers ?? []),
    ] as TeamPlayer[];
    return allPlayers.find((p) => p.id === playerId)?.role ?? null;
  }, [playerId, teamDoc]);

  const roleLabel = React.useMemo<string>(() => {
    const hasBatting = battingRows.length > 0;
    const hasPitching = pitchingRows.length > 0;
    if (hasBatting && hasPitching) return "Batter / Pitcher";
    if (hasPitching) return "Pitcher";
    if (hasBatting) return "Batter";
    return "";
  }, [battingRows, pitchingRows]);

  return {
    loading,
    battingRows,
    pitchingRows,
    playerName,
    shirtNumber,
    roleLabel,
    rosterPlayerKeys,
    rosterRole,
    prevKey,
    nextKey,
    navigateToPlayer,
  };
}
