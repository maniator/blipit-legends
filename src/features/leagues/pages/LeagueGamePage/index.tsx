import * as React from "react";

import { playoffGameOf } from "@blipit/league";
import AppLoadingFallback from "@feat/gameplay/components/AppLoadingFallback";
import Game from "@feat/gameplay/components/Game";
import GamePageWrapper from "@feat/gameplay/components/GamePageWrapper";
import type { GamePlace } from "@feat/gameplay/context/gamePlace";
import { GamePlaceProvider } from "@feat/gameplay/context/gamePlace";
import { continueLeagueGame, keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { noteKeptEngineGames } from "@feat/leagues/storage/seasonGameProgress";
import { countFinishedLeagueGames } from "@feat/leagues/utils/finishNewEngineGame";
import type { LeagueGame } from "@feat/leagues/utils/leagueGame";
import {
  loadLeagueGame,
  loadStarterChoices,
  setUpLeagueGame,
} from "@feat/leagues/utils/leagueGame";
import { isTheFinal } from "@feat/leagues/utils/playoffNames";
import type { StarterChoice } from "@feat/leagues/utils/starterChoices";
import { leagueSchedulePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { useLocation, useNavigate, useOutletContext, useParams } from "react-router";

import { getDb } from "@storage/db";
import type {
  AppShellOutletContext,
  ExhibitionGameSetup,
  GameLocationState,
  LeagueGameLocationState,
} from "@storage/types";

import { isChoiceFollowed, markChoiceFollowed } from "./followedChoices";
import LeagueGameNotice from "./LeagueGameNotice";

type Choice = NonNullable<LeagueGameLocationState>["choice"];

type View =
  | { name: "loading" }
  | { name: "notice"; game: LeagueGame; starters?: StarterChoice[] }
  | { name: "failed"; seasonId: string | null }
  /** Without a setup, `Game` continues the league game that was left. */
  | { name: "playing"; seasonId: string; day: number; setup: ExhibitionGameSetup | null };

const doNothing = () => {};

/**
 * One league game at its own address. The address only says which game: whether it can be played
 * comes from the season, and an address alone (a bookmark, the back button) never starts a game.
 */
const OpenLeagueGame: React.FunctionComponent<{ seasonGameId: string }> = ({ seasonGameId }) => {
  const ctx = useOutletContext<AppShellOutletContext>();
  const navigate = useNavigate();
  const location = useLocation();
  // What the player pressed to get here. It survives a reload, but is followed only once.
  const [choice, setChoice] = React.useState<Choice | null>(() =>
    isChoiceFollowed(location.key)
      ? null
      : ((location.state as LeagueGameLocationState)?.choice ?? null),
  );
  const round = playoffGameOf({ id: seasonGameId })?.round ?? null;
  const leadsTo = round === null ? "schedule" : isTheFinal(round) ? "final" : "playoffs";
  const [starterId, setStarterId] = React.useState<string | null>(null);
  const [view, setView] = React.useState<View>({ name: "loading" });

  React.useEffect(() => {
    let cancelled = false;
    let seasonId: string | null = null;
    const open = async (): Promise<View> => {
      const db = await getDb();
      // A reload can land between storing the final pitch and updating the standings.
      await countFinishedLeagueGames(db, seasonGameId);
      if (cancelled) return { name: "loading" };
      const game = await loadLeagueGame(db, seasonGameId);
      if (game.status === "unknown") return { name: "notice", game };
      seasonId = game.seasonId;
      if (game.status !== "open") return { name: "notice", game };
      // On the new engine the database has the game that was left, also when its note is gone.
      await noteKeptEngineGames(db);
      // In the playoffs, the player also says who starts for their team, unless the game has begun.
      const mayChooseStarter =
        game.playoff !== null && game.playersSide !== null && !keptLeagueGame(seasonGameId);
      if (mayChooseStarter && starterId === null) {
        const starters = await loadStarterChoices(db, seasonGameId);
        if (starters.length > 0) return { name: "notice", game, starters };
      }
      if (choice !== null) {
        const managedTeam = choice === "manage" ? game.playersSide : null;
        const setup = await setUpLeagueGame(db, seasonGameId, { managedTeam, starterId });
        return { name: "playing", seasonId, day: game.day, setup };
      }
      // Asked last, so that a page that was left meanwhile changes nothing.
      if (!cancelled && continueLeagueGame(seasonGameId, game.playersSide)) {
        return { name: "playing", seasonId, day: game.day, setup: null };
      }
      return { name: "notice", game };
    };
    open()
      .catch((err: unknown): View => {
        appLog.error("[LeagueGamePage] could not open the game:", err);
        return { name: "failed", seasonId };
      })
      .then((next) => {
        if (!cancelled) setView(next);
      });
    return () => {
      cancelled = true;
    };
  }, [seasonGameId, choice, starterId]);

  const handleConsumeSetup = React.useCallback(
    () => markChoiceFollowed(location.key),
    [location.key],
  );

  const place = React.useMemo<GamePlace>(
    () => ({
      leadsTo,
      openSave: (save) => {
        const state: GameLocationState = { pendingLoadSave: save, pendingGameSetup: null };
        navigate("/game", { state });
      },
    }),
    [navigate, leadsTo],
  );

  if (view.name === "loading") return <AppLoadingFallback label="Loading game…" />;
  if (view.name === "failed") return <LeagueGameNotice game={null} seasonId={view.seasonId} />;
  if (view.name === "notice") {
    const { game } = view;
    return (
      <LeagueGameNotice
        game={game}
        seasonId={game.status === "unknown" ? null : game.seasonId}
        starters={view.starters}
        choice={choice}
        onChoose={(chosen, chosenStarterId) => {
          setView({ name: "loading" });
          setStarterId(chosenStarterId);
          setChoice(chosen);
        }}
      />
    );
  }

  const leave = () =>
    navigate(
      leadsTo === "schedule"
        ? leagueSchedulePath(view.seasonId, view.day)
        : `/leagues/${view.seasonId}`,
    );
  return (
    <GamePlaceProvider value={place}>
      <GamePageWrapper>
        {(onSavingStateChange) => (
          <Game
            onBackToHome={leave}
            onNewGame={leave}
            onGameSessionStarted={ctx.onGameSessionStarted}
            pendingGameSetup={view.setup}
            onConsumeGameSetup={handleConsumeSetup}
            pendingLoadSave={null}
            onConsumePendingLoad={doNothing}
            onSavingStateChange={onSavingStateChange}
            onGameOver={ctx.onGameOver}
          />
        )}
      </GamePageWrapper>
    </GamePlaceProvider>
  );
};

/** Starts over for each game, so that nothing of one league game is left in the next. */
const LeagueGamePage: React.FunctionComponent = () => {
  const { seasonGameId = "" } = useParams<{ seasonGameId: string }>();
  return <OpenLeagueGame key={seasonGameId} seasonGameId={seasonGameId} />;
};

export default LeagueGamePage;
