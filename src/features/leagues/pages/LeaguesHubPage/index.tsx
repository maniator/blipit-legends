import * as React from "react";

import { SrOnly } from "@feat/gameplay/components/LineScore/styles";
import AbandonedSeason from "@feat/leagues/components/AbandonedSeason";
import ChampionBanners from "@feat/leagues/components/ChampionBanners";
import IdleLeagues from "@feat/leagues/components/IdleLeagues";
import NextSeasonButton from "@feat/leagues/components/NextSeasonButton";
import { NextSteps, PlayLink, StepLink } from "@feat/leagues/components/NextSeasonButton/styles";
import RunningLeagueCard from "@feat/leagues/components/RunningLeagueCard";
import SeasonRecap from "@feat/leagues/components/SeasonRecap";
import { SectionHeading } from "@feat/leagues/components/SeasonRecap/styles";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { rememberLeagueOpenedFrom } from "@feat/leagues/utils/leagueWayBack";
import { STATUS_LABELS } from "@feat/leagues/utils/statusLabels";
import EmptyState from "@shared/components/EmptyState";
import Icon from "@shared/components/Icon";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";
import { RxDatabaseProvider } from "rxdb/plugins/react";

import type { BallgameDb } from "@storage/db";
import { getDb } from "@storage/db";
import type { SeasonRecord, TeamRecord } from "@storage/types";

import {
  AbandonedNotice,
  ComingLater,
  HubHeading,
  LeagueActions,
  LoadingState,
  PageTitle,
  PastSeasonsDetails,
  SeasonItemLink,
  SeasonItemMeta,
  SeasonList,
  SeasonListItem,
  SectionActions,
} from "./styles";

const ALL_SEASONS_QUERY = { selector: {}, sort: [{ createdAt: "desc" as const }] };
const ALL_TEAMS_QUERY = { selector: {} };

const comingLater = <ComingLater>Coming later: trades and injuries.</ComingLater>;

const LeaguesHubPageInner: React.FunctionComponent = () => {
  const navigate = useNavigate();

  const { records: seasons, loading: seasonsLoading } = useStoredRecords<SeasonRecord>(
    "seasons",
    ALL_SEASONS_QUERY,
  );
  const { records: clubs, loading: teamsLoading } = useStoredRecords<TeamRecord>(
    "teams",
    ALL_TEAMS_QUERY,
  );

  const loading = seasonsLoading || teamsLoading;
  const hasCustomTeams = clubs.length > 0;

  const runningSeasons = seasons.filter((s) => s.status === "active");
  const historicalSeasons = seasons.filter((s) => s.status !== "active");
  const wonSeasons = React.useMemo(
    () => seasons.filter((s) => s.status === "complete" && s.championTeamId),
    [seasons],
  );
  const hasAnySeasons = seasons.length > 0;

  // Its card is gone by then, and the focus with it.
  const [abandoned, setAbandoned] = React.useState<SeasonRecord | null>(null);
  const noticeRef = React.useRef<HTMLParagraphElement>(null);
  const isAbandonedGone =
    abandoned !== null && historicalSeasons.some(({ id }) => id === abandoned.id);
  React.useEffect(() => {
    if (isAbandonedGone) noticeRef.current?.focus();
  }, [isAbandonedGone, abandoned]);

  if (loading) {
    return (
      <PageContainer data-testid="leagues-hub">
        <PageHeader>
          <BackBtn type="button" onClick={() => navigate("/")} aria-label="Back to home">
            ← Home
          </BackBtn>
        </PageHeader>
        <PageTitle>Leagues</PageTitle>
        <LoadingState>Loading…</LoadingState>
      </PageContainer>
    );
  }

  if (!hasAnySeasons) {
    return (
      <PageContainer data-testid="leagues-hub">
        <PageHeader>
          <BackBtn type="button" onClick={() => navigate("/")} aria-label="Back to home">
            ← Home
          </BackBtn>
        </PageHeader>
        <HubHeading>
          <PageTitle>Leagues</PageTitle>
          <PlayLink to="/leagues/new" data-testid="hub-start-season">
            <Icon name="plus" size={20} /> Start a league
          </PlayLink>
        </HubHeading>
        <EmptyState
          panel
          icon={<Icon name="trophy" size={50} />}
          title="Who wins the pennant?"
          body="Bring your own team or generate a whole league. Manage from the dugout or watch the race for the playoffs."
        >
          <SectionActions>
            {hasCustomTeams ? (
              <StepLink to="/teams" data-testid="hub-manage-teams">
                Manage teams
              </StepLink>
            ) : (
              <StepLink to="/teams/new" data-testid="hub-build-first-team">
                Create a team
              </StepLink>
            )}
            <StepLink to="/leagues/new?mode=allAutogen" data-testid="hub-start-autogen">
              Set up a season
            </StepLink>
          </SectionActions>
        </EmptyState>
        {comingLater}
      </PageContainer>
    );
  }

  const pastSeasons = historicalSeasons.length > 0 && (
    <PastSeasonsDetails data-testid="hub-past-seasons">
      <summary>Past seasons ({historicalSeasons.length})</summary>
      <SeasonList>
        {historicalSeasons.map((s) => (
          <SeasonListItem key={s.id}>
            <SeasonItemLink
              href={`/leagues/${s.id}`}
              onClick={(e: React.MouseEvent) => {
                e.preventDefault();
                navigate(`/leagues/${s.id}`);
              }}
            >
              {s.name}
            </SeasonItemLink>
            <SeasonItemMeta>{STATUS_LABELS[s.status]}</SeasonItemMeta>
          </SeasonListItem>
        ))}
      </SeasonList>
    </PastSeasonsDetails>
  );

  const startLeague = (
    <StepLink to="/leagues/new" data-testid="hub-start-new-season">
      Start a new league
    </StepLink>
  );
  const isPlaying = runningSeasons.length > 0;
  // Leagues run side by side, so the last one to end needn't be the last one that began.
  const endOf = ({ completedAt, createdAt }: SeasonRecord) => completedAt ?? createdAt;
  const lastSeason = [...historicalSeasons].sort((a, b) => endOf(b) - endOf(a)).at(0);

  let main: React.ReactNode = null;
  if (isPlaying) {
    // State 3 — One or more leagues being played
    main = (
      <section aria-labelledby="leagues-in-play">
        <SectionHeading id="leagues-in-play">
          In play now{runningSeasons.length > 1 && ` (${runningSeasons.length})`}
        </SectionHeading>
        {runningSeasons.map((season) => (
          <RunningLeagueCard
            key={season.id}
            season={season}
            onAbandoned={() => setAbandoned(season)}
          />
        ))}
        <LeagueActions>
          {startLeague}
          <StepLink to="/teams" data-testid="hub-view-teams">
            Manage teams
          </StepLink>
        </LeagueActions>
      </section>
    );
  } else if (lastSeason) {
    // State 4 — Nothing being played, look back at the last season
    const nextSteps = (
      <NextSteps>
        <NextSeasonButton season={lastSeason} />
        {startLeague}
        <StepLink to={`/leagues/${lastSeason.id}`} data-testid="hub-view-champion">
          View season
        </StepLink>
      </NextSteps>
    );
    main =
      lastSeason.status === "complete" ? (
        <SeasonRecap season={lastSeason} backLabel="Leagues">
          {nextSteps}
        </SeasonRecap>
      ) : (
        <AbandonedSeason season={lastSeason} isNamed>
          {nextSteps}
        </AbandonedSeason>
      );
  }

  return (
    <PageContainer data-testid="leagues-hub">
      <PageHeader>
        <BackBtn type="button" onClick={() => navigate("/")} aria-label="Back to home">
          ← Home
        </BackBtn>
      </PageHeader>
      <PageTitle>Leagues</PageTitle>
      {isAbandonedGone &&
        (isPlaying ? (
          <AbandonedNotice ref={noticeRef} tabIndex={-1}>
            You abandoned {abandoned.name}. You can find it under Past seasons.
          </AbandonedNotice>
        ) : (
          // Everybody can see it in the panel below.
          <SrOnly as="p" ref={noticeRef} tabIndex={-1}>
            You abandoned {abandoned.name}.
          </SrOnly>
        ))}
      {main}
      {comingLater}
      <IdleLeagues seasons={seasons} except={isPlaying ? undefined : lastSeason} />
      {wonSeasons.length > 0 && (
        <section aria-labelledby="champions">
          <SectionHeading id="champions">Your champions</SectionHeading>
          <ChampionBanners seasons={wonSeasons} playOnAfter={isPlaying ? undefined : lastSeason} />
        </section>
      )}
      {/* Won seasons already have a banner that opens them. */}
      {historicalSeasons.length > Math.max(isPlaying ? 0 : 1, wonSeasons.length) && pastSeasons}
    </PageContainer>
  );
};

const LeaguesHubPage: React.FunctionComponent = () => {
  const [db, setDb] = React.useState<BallgameDb | null>(null);

  React.useEffect(() => rememberLeagueOpenedFrom("leagues"), []);

  React.useEffect(() => {
    getDb()
      .then(setDb)
      .catch((err: unknown) => appLog.error("[LeaguesHubPage] DB init failed:", err));
  }, []);

  if (!db) {
    return (
      <PageContainer data-testid="leagues-hub">
        <PageHeader>
          <BackBtn type="button" disabled aria-label="Go back">
            ← Home
          </BackBtn>
        </PageHeader>
        <PageTitle>Leagues</PageTitle>
        <LoadingState>Loading…</LoadingState>
      </PageContainer>
    );
  }

  return (
    <RxDatabaseProvider
      database={db as unknown as Parameters<typeof RxDatabaseProvider>[0]["database"]}
    >
      <LeaguesHubPageInner />
    </RxDatabaseProvider>
  );
};

export default LeaguesHubPage;
