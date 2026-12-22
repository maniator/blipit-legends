/**
 * usePlayerCareerData — data-loading hook for PlayerCareerPage.
 *
 * Fetches batting/pitching game rows and derives the prev/next roster navigation keys from the :teamId URL parameter
 * (route: /stats/:teamId/players/:playerId).
 */
import * as React from "react";

import type { CardPlayer } from "@feat/careerStats/components/CareerCard";
import { usePlayerRecord } from "@feat/careerStats/hooks/usePlayerRecord";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { teamShirtNumbers } from "@shared/utils/teamShirtNumbers";
import { useLocation, useNavigate, useParams } from "react-router";

import type { TeamPlayer } from "@storage/types";

/** Formats a createdAt timestamp as a short date string (YYYY-MM-DD). */
export function formatDate(createdAt: number): string {
  return new Date(createdAt).toISOString().slice(0, 10);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function usePlayerCareerData(playerId: string | undefined) {
  const navigate = useNavigate();
  const { state, search } = useLocation();
  const { teamId } = useParams<{ teamId?: string }>();

  // Fetch the team doc directly from DB by its ID — no array scan needed.
  const teamDoc = useTeamWithRoster(teamId || undefined);

  const { loading, record } = usePlayerRecord(playerId);

  const roster = React.useMemo<TeamPlayer[]>(() => {
    if (!teamDoc) return [];
    const { lineup = [], bench = [], pitchers = [] } = teamDoc.roster;
    const all = [...(lineup ?? []), ...(bench ?? []), ...(pitchers ?? [])];
    return [...new Map(all.map((player) => [player.id, player])).values()];
  }, [teamDoc]);
  const rosterPlayerKeys = React.useMemo(() => roster.map(({ id }) => id), [roster]);

  const currentIdx = rosterPlayerKeys.indexOf(playerId ?? "");
  const prevKey = currentIdx > 0 ? rosterPlayerKeys[currentIdx - 1] : null;
  const nextKey =
    currentIdx >= 0 && currentIdx < rosterPlayerKeys.length - 1
      ? rosterPlayerKeys[currentIdx + 1]
      : null;

  // Replaces the address, so that Back leads out from any player.
  const navigateToPlayer = React.useCallback(
    (id: string) => {
      const path = teamId
        ? `/stats/${encodeURIComponent(teamId)}/players/${encodeURIComponent(id)}`
        : `/stats/players/${encodeURIComponent(id)}`;
      navigate(path + search, { replace: true, state });
    },
    [navigate, teamId, state, search],
  );

  const shirtNumber = React.useMemo(
    () => (playerId && teamDoc ? teamShirtNumbers(teamDoc).get(playerId) : undefined),
    [playerId, teamDoc],
  );

  const onRoster = roster.find(({ id }) => id === playerId);
  const lastLine = record.batting.at(-1) ?? record.pitching.at(-1);
  const hasLeft = teamDoc && !onRoster && lastLine;
  const teamName = teamDoc && [teamDoc.city, teamDoc.name].filter(Boolean).join(" ");
  const player: CardPlayer = {
    // As the player is called now. The numbers can be from before a new name.
    name: onRoster?.name || lastLine?.nameAtGameTime || "Unknown Player",
    number: shirtNumber,
    teamName: (teamName && (hasLeft ? `Used to play for the ${teamName}` : teamName)) || undefined,
    position: onRoster && (onRoster.pitchingRole || onRoster.position),
    handedness: onRoster?.handedness,
    role: onRoster?.role ?? null,
  };

  return { loading, record, player, teamDoc, rosterPlayerKeys, prevKey, nextKey, navigateToPlayer };
}
