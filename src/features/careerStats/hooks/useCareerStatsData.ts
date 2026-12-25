import * as React from "react";

import {
  loadCareerGames,
  loadTeamLines,
  type StatLines,
} from "@feat/careerStats/storage/careerGames";
import {
  type CareerParts,
  careerParts,
  NO_PARTS,
  playoffSeasonsOf,
} from "@feat/careerStats/utils/gameChoices";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { useNavigate, useParams } from "react-router";

import { getDb } from "@storage/db";

import { currentPlayerNames } from "../utils/currentPlayerNames";

/** Everything of one team, before any games are picked out of it. */
interface TeamCareer extends StatLines {
  teamId: string;
  parts: CareerParts;
}

const NO_CAREER: Omit<TeamCareer, "teamId"> = {
  batting: [],
  pitching: [],
  parts: NO_PARTS,
};

const withNames = <Line extends { playerId: string; nameAtGameTime: string }>(
  lines: Line[],
  names: ReadonlyMap<string, string>,
): Line[] =>
  lines.map((line) => ({
    ...line,
    nameAtGameTime: names.get(line.playerId) || line.nameAtGameTime,
  }));

async function loadTeamCareer(teamId: string): Promise<TeamCareer> {
  const [lines, { gamesOf, seasons, seasonTeams }] = await Promise.all([
    loadTeamLines(teamId),
    loadCareerGames([teamId]),
  ]);
  const games = gamesOf.get(teamId)!;
  const playoffSeasonIds = playoffSeasonsOf(games);
  return {
    teamId,
    ...lines,
    parts: careerParts({ games, seasons, seasonTeams, playoffSeasonIds }),
  };
}

export function useCareerStatsData() {
  const { teamId: routeTeamId } = useParams<{ teamId?: string }>();
  const navigate = useNavigate();
  const { teams: customTeams, loading: teamsLoading } = useCustomTeams();

  const selectedTeamId = routeTeamId ?? "";

  const [teamsWithHistory, setTeamsWithHistory] = React.useState<string[]>([]);
  const [historyKnown, setHistoryKnown] = React.useState(false);
  const [answer, setAnswer] = React.useState<TeamCareer | null>(null);

  const selectableTeamIds = React.useMemo<string[]>(() => {
    const customIds = customTeams.map((team) => team.id).sort((a, b) => a.localeCompare(b));
    const historyIds = [...teamsWithHistory].sort((a, b) => a.localeCompare(b));
    return Array.from(new Set([...customIds, ...historyIds]));
  }, [customTeams, teamsWithHistory]);

  React.useEffect(() => {
    // Use a reactive subscription so this updates automatically when new games
    // are inserted (e.g. after an import), eliminating the WebKit import-then-query
    // race where the one-shot query fired before IndexedDB writes had propagated.
    let cancelled = false;
    let subscription: { unsubscribe: () => void } | null = null;

    getDb()
      .then((db) => {
        if (cancelled) return;
        subscription = db.completedGames.find().$.subscribe((completedGames) => {
          if (cancelled) return;
          const ids = new Set<string>();
          for (const game of completedGames) {
            const row = game.toJSON();
            ids.add(row.homeTeamId);
            ids.add(row.awayTeamId);
          }
          setTeamsWithHistory(Array.from(ids));
          setHistoryKnown(true);
        });
      })
      .catch((err) => {
        appLog.error("[useCareerStatsData] Failed to subscribe to completedGames:", err);
        if (!cancelled) setHistoryKnown(true);
      });

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  // The router shows a new address a moment after it is asked to. Until then the URL still has no
  // team, and the redirect below must not replace the one just picked.
  const picked = React.useRef(false);
  const selectTeam = (id: string) => {
    picked.current = true;
    navigate(`/stats/${encodeURIComponent(id)}`);
  };

  // With no team in the URL yet, open the first one that has played: the others have nothing to show.
  React.useEffect(() => {
    if (selectedTeamId) picked.current = false;
    if (teamsLoading || !historyKnown || selectableTeamIds.length === 0) return;
    if (selectedTeamId || picked.current) return;
    const first = selectableTeamIds.find((id) => teamsWithHistory.includes(id));
    navigate(`/stats/${first ?? selectableTeamIds[0]}`, { replace: true });
  }, [teamsLoading, historyKnown, teamsWithHistory, selectableTeamIds, selectedTeamId, navigate]);

  // Loaded again when a game ends or arrives by import. The old numbers stay until then.
  React.useEffect(() => {
    if (!selectedTeamId) return;
    let cancelled = false;
    loadTeamCareer(selectedTeamId)
      .catch((err) => {
        appLog.error("[useCareerStatsData] Failed to load stats for team:", selectedTeamId, err);
        return null;
      })
      .then((career) => {
        if (cancelled) return;
        // Numbers that are there already are better than none.
        setAnswer(
          (old) =>
            career ??
            (old?.teamId === selectedTeamId ? old : { teamId: selectedTeamId, ...NO_CAREER }),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTeamId, teamsWithHistory]);

  const career = answer?.teamId === selectedTeamId ? answer : null;

  const selectedCustomTeam = React.useMemo(
    () => customTeams.find((team) => team.id === selectedTeamId),
    [customTeams, selectedTeamId],
  );

  // As the players are called now, also in games from before a new name.
  const { batting, pitching } = career ?? NO_CAREER;
  const names = React.useMemo(() => currentPlayerNames(selectedCustomTeam), [selectedCustomTeam]);
  const namedBatting = React.useMemo(() => withNames(batting, names), [batting, names]);
  const namedPitching = React.useMemo(() => withNames(pitching, names), [pitching, names]);

  const noTeams = !teamsLoading && selectableTeamIds.length === 0;

  return {
    ...(career ?? NO_CAREER),
    batting: namedBatting,
    pitching: namedPitching,
    customTeams,
    dataLoading: selectedTeamId !== "" && career === null,
    noTeams,
    selectTeam,
    selectableTeamIds,
    selectedCustomTeam,
    selectedTeamId,
  };
}
