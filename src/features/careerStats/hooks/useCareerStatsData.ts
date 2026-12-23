import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { useNavigate, useParams } from "react-router";

import { getDb } from "@storage/db";
import type { TeamCareerSummary } from "@storage/types";

import { currentPlayerNames } from "../utils/currentPlayerNames";
import type { BattingRow, PitchingRow } from "./careerStatsShared";

export function useCareerStatsData() {
  const { teamId: routeTeamId } = useParams<{ teamId?: string }>();
  const navigate = useNavigate();
  const { teams: customTeams, loading: teamsLoading } = useCustomTeams();

  const selectedTeamId = routeTeamId ?? "";

  const [teamsWithHistory, setTeamsWithHistory] = React.useState<string[]>([]);
  const [historyKnown, setHistoryKnown] = React.useState(false);
  const [battingRows, setBattingRows] = React.useState<BattingRow[]>([]);
  const [pitchingRows, setPitchingRows] = React.useState<PitchingRow[]>([]);
  const [dataLoading, setDataLoading] = React.useState(false);
  const [teamSummary, setTeamSummary] = React.useState<TeamCareerSummary | null>(null);
  const [hrLeader, setHrLeader] =
    React.useState<Awaited<ReturnType<typeof GameHistoryStore.getTeamBattingLeaders>>["hrLeader"]>(
      null,
    );
  const [avgLeader, setAvgLeader] =
    React.useState<Awaited<ReturnType<typeof GameHistoryStore.getTeamBattingLeaders>>["avgLeader"]>(
      null,
    );
  const [rbiLeader, setRbiLeader] =
    React.useState<Awaited<ReturnType<typeof GameHistoryStore.getTeamBattingLeaders>>["rbiLeader"]>(
      null,
    );
  const [eraLeader, setEraLeader] =
    React.useState<
      Awaited<ReturnType<typeof GameHistoryStore.getTeamPitchingLeaders>>["eraLeader"]
    >(null);
  const [savesLeader, setSavesLeader] =
    React.useState<
      Awaited<ReturnType<typeof GameHistoryStore.getTeamPitchingLeaders>>["savesLeader"]
    >(null);
  const [strikeoutsLeader, setStrikeoutsLeader] =
    React.useState<
      Awaited<ReturnType<typeof GameHistoryStore.getTeamPitchingLeaders>>["strikeoutsLeader"]
    >(null);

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

  React.useEffect(() => {
    if (!selectedTeamId) {
      setBattingRows([]);
      setPitchingRows([]);
      setTeamSummary(null);
      setHrLeader(null);
      setAvgLeader(null);
      setRbiLeader(null);
      setEraLeader(null);
      setSavesLeader(null);
      setStrikeoutsLeader(null);
      setDataLoading(false);
      return;
    }

    let cancelled = false;
    setDataLoading(true);

    async function loadStats() {
      try {
        const [batting, pitching, summary] = await Promise.all([
          GameHistoryStore.getTeamCareerBattingStats(selectedTeamId),
          GameHistoryStore.getTeamCareerPitchingStats(selectedTeamId),
          GameHistoryStore.getTeamCareerSummary(selectedTeamId),
        ]);
        const [battingLeaders, pitchingLeaders] = await Promise.all([
          GameHistoryStore.getTeamBattingLeaders(selectedTeamId, { rows: batting }),
          GameHistoryStore.getTeamPitchingLeaders(selectedTeamId, { rows: pitching }),
        ]);
        if (cancelled) return;

        setBattingRows(batting);
        setPitchingRows(pitching);
        setTeamSummary(summary);
        setHrLeader(battingLeaders.hrLeader);
        setAvgLeader(battingLeaders.avgLeader);
        setRbiLeader(battingLeaders.rbiLeader);
        setEraLeader(pitchingLeaders.eraLeader);
        setSavesLeader(pitchingLeaders.savesLeader);
        setStrikeoutsLeader(pitchingLeaders.strikeoutsLeader);
      } catch (err) {
        if (!cancelled) {
          appLog.error("[useCareerStatsData] Failed to load stats for team:", selectedTeamId, err);
          setBattingRows([]);
          setPitchingRows([]);
          setTeamSummary(null);
          setHrLeader(null);
          setAvgLeader(null);
          setRbiLeader(null);
          setEraLeader(null);
          setSavesLeader(null);
          setStrikeoutsLeader(null);
        }
      } finally {
        if (!cancelled) {
          setDataLoading(false);
        }
      }
    }

    void loadStats();
    return () => {
      cancelled = true;
    };
  }, [selectedTeamId]);

  const isEmpty =
    !dataLoading && selectedTeamId !== "" && battingRows.length === 0 && pitchingRows.length === 0;

  /**
   * True when the selected team has at least one CompletedGameRecord in the DB,
   * even if no per-player batting/pitching rows were written (e.g. headless
   * season games, which track only scores in v1).
   */
  const hasCompletedGames = React.useMemo(
    () => teamsWithHistory.includes(selectedTeamId),
    [teamsWithHistory, selectedTeamId],
  );

  const selectedCustomTeam = React.useMemo(
    () => customTeams.find((team) => team.id === selectedTeamId),
    [customTeams, selectedTeamId],
  );

  // A renamed player goes by the new name here. Those who left the team keep their last one.
  const renamed = React.useMemo(() => {
    const names = currentPlayerNames(selectedCustomTeam);
    return <T extends { playerId: string; nameAtGameTime: string }>(row: T): T => ({
      ...row,
      nameAtGameTime: names.get(row.playerId) ?? row.nameAtGameTime,
    });
  }, [selectedCustomTeam]);
  const namedBattingRows = React.useMemo(() => battingRows.map(renamed), [battingRows, renamed]);
  const namedPitchingRows = React.useMemo(() => pitchingRows.map(renamed), [pitchingRows, renamed]);

  const noTeams = !teamsLoading && selectableTeamIds.length === 0;

  return {
    avgLeader: avgLeader && renamed(avgLeader),
    battingRows: namedBattingRows,
    customTeams,
    dataLoading,
    eraLeader: eraLeader && renamed(eraLeader),
    hasCompletedGames,
    hrLeader: hrLeader && renamed(hrLeader),
    isEmpty,
    noTeams,
    pitchingRows: namedPitchingRows,
    rbiLeader: rbiLeader && renamed(rbiLeader),
    savesLeader: savesLeader && renamed(savesLeader),
    selectTeam,
    selectableTeamIds,
    selectedCustomTeam,
    selectedTeamId,
    strikeoutsLeader: strikeoutsLeader && renamed(strikeoutsLeader),
    teamSummary,
  };
}
