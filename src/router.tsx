import * as React from "react";

import ManageTeamsScreen from "@feat/customTeams/pages/ManageTeamsScreen";
import AppLoadingFallback from "@feat/gameplay/components/AppLoadingFallback";
import AppShell from "@feat/gameplay/components/AppShell";
import HomeScreen from "@feat/gameplay/components/HomeScreen";
import RootLayout from "@feat/gameplay/components/RootLayout";
import { resetStaleInProgressGames } from "@feat/league/sim/resetStaleGames";
import { withSeasonLockIfFree } from "@feat/league/utils/seasonLock";
import { settleActiveSeasons } from "@feat/league/utils/settleSeason";
import { noteKeptEngineGames } from "@feat/leagues/storage/seasonGameProgress";
import { countFinishedLeagueGames } from "@feat/leagues/utils/finishNewEngineGame";
import { type HomeLeagues, loadHomeLeagues } from "@feat/leagues/utils/homeLeagues";
import { rememberLeagueOpenedFrom } from "@feat/leagues/utils/leagueWayBack";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import {
  createBrowserRouter,
  Navigate,
  redirect,
  useNavigate,
  useOutletContext,
} from "react-router";

import { getDb } from "@storage/db";
import type { AppShellOutletContext } from "@storage/types";

const CareerStatsPage = React.lazy(() => import("@feat/careerStats/pages/CareerStatsPage"));
const ContactPage = React.lazy(() => import("@feat/contact/pages/ContactPage"));
const ExhibitionSetupPage = React.lazy(() => import("@feat/exhibition/pages/ExhibitionSetupPage"));
const GamePage = React.lazy(() => import("@feat/gameplay/pages/GamePage"));
const CreditsPage = React.lazy(() => import("@feat/help/pages/CreditsPage"));
const HelpFallbackPage = React.lazy(() => import("@feat/help/pages/HelpFallbackPage"));
const LeagueGamePage = React.lazy(() => import("@feat/leagues/pages/LeagueGamePage"));
const LeagueSetupWizard = React.lazy(() => import("@feat/leagues/pages/LeagueSetupWizard"));
const LeaguesHubPage = React.lazy(() => import("@feat/leagues/pages/LeaguesHubPage"));
const PlayerCareerPage = React.lazy(() => import("@feat/careerStats/pages/PlayerCareerPage"));
const SavesPage = React.lazy(() => import("@feat/saves/pages/SavesPage"));
const SeasonGamePage = React.lazy(() => import("@feat/leagues/pages/SeasonGamePage"));
const SeasonHomePage = React.lazy(() => import("@feat/leagues/pages/SeasonHomePage"));
const SeasonPlayerPage = React.lazy(() => import("@feat/leagues/pages/SeasonPlayerPage"));
const SeasonSchedulePage = React.lazy(() => import("@feat/leagues/pages/SeasonSchedulePage"));
const SeasonTeamPage = React.lazy(() => import("@feat/leagues/pages/SeasonTeamPage"));

function LazyRoute({ children }: { children: React.ReactNode }) {
  return (
    <React.Suspense fallback={<AppLoadingFallback label="Loading page…" />}>
      {children}
    </React.Suspense>
  );
}

/** What home showed last, so that coming back doesn't start with an empty card. */
let shownLeagues: HomeLeagues | undefined;

/** Route element for `/` — reads navigation callbacks from AppShell outlet context. */
function HomeRoute() {
  const ctx = useOutletContext<AppShellOutletContext>();
  const navigate = useNavigate();

  const [leagues, setLeagues] = React.useState(shownLeagues);

  React.useEffect(() => {
    getDb()
      .then(loadHomeLeagues)
      .then((found) => {
        // Don't show a stale score, or a game just completed, on a later visit.
        shownLeagues = { inPlay: found.inPlay, hasPastSeasons: found.hasPastSeasons };
        setLeagues(found);
      })
      .catch((err: unknown) => {
        appLog.warn("[home] could not read the leagues:", err);
        // Both ways on stay open.
        setLeagues({ inPlay: [], hasPastSeasons: true });
      });
  }, []);

  return (
    <HomeScreen
      onNewGame={ctx.onNewGame}
      onLoadSaves={ctx.onLoadSaves}
      onManageTeams={ctx.onManageTeams}
      onResumeLeagueGame={(id) => navigate(leagueGamePath(id))}
      onLoadSave={ctx.onLoadSave}
      onResumeCurrent={ctx.hasActiveSession ? ctx.onResumeCurrent : undefined}
      onHelp={ctx.onHelp}
      onContact={ctx.onContact}
      onCredits={() => navigate("/credits")}
      onStatsIntro={ctx.onCareerStats}
      onCareerStats={ctx.hasCareerStats ? ctx.onCareerStats : undefined}
      leagues={leagues}
      onContinueSeason={(id) => {
        rememberLeagueOpenedFrom("home");
        navigate(`/leagues/${id}`);
      }}
      onOpenLeagues={() => navigate("/leagues")}
      onStartLeague={() => {
        rememberLeagueOpenedFrom("home");
        navigate("/leagues/new");
      }}
    />
  );
}

/** Route element for `/teams`, `/teams/new`, `/teams/:teamId/edit`. */
function TeamsRoute() {
  const ctx = useOutletContext<AppShellOutletContext>();
  return <ManageTeamsScreen onBack={ctx.onBackToHome} hasActiveGame={ctx.hasActiveSession} />;
}

/**
 * Route element for `/game`.
 * Renders GamePage as a real route element.
 */
function GameRoute() {
  return (
    <LazyRoute>
      <GamePage />
    </LazyRoute>
  );
}

/**
 * Resets league games left in progress by an interrupted simulation, and finishes settling
 * results that were stored, so the pages that play games never see a stuck game or day.
 * A failure must not take the page down.
 */
const resetStaleGamesLoader = async (): Promise<null> => {
  try {
    // When games are being played nothing is stale, and the page should not wait for them.
    let isBusy = true;
    await withSeasonLockIfFree(async () => {
      isBusy = false;
      await resetStaleInProgressGames();
      await settleActiveSeasons(await getDb());
    });
    const db = await getDb();
    const counted = countFinishedLeagueGames(db).catch((err: unknown) => {
      appLog.warn("[leagues loader] could not count finished league games:", err);
    });
    if (!isBusy) await counted;
    await noteKeptEngineGames(db);
  } catch (err) {
    appLog.warn("[leagues loader] could not recover interrupted season games:", err);
  }
  return null;
};

/**
 * Application data router.
 *
 * Route tree:
 *   / (RootLayout – ErrorBoundary wrapper)
 *     AppShell – layout; provides outlet context for child routes
 *       /                         → HomeRoute        → HomeScreen
 *       /game                     → GameRoute        → GamePage → Game
 *       /game/league/:seasonGameId → LeagueGamePage → Game (one league game)
 *       /teams                    → TeamsRoute       → ManageTeamsScreen (list)
 *       /teams/new                → TeamsRoute       → ManageTeamsScreen (create editor)
 *       /teams/:teamId/edit       → TeamsRoute       → ManageTeamsScreen (edit editor)
 *       /stats                    → CareerStatsPage  (redirects to /stats/:firstTeam)
 *       /stats/:teamId            → CareerStatsPage
 *       /stats/:teamId/players/:playerId → PlayerCareerPage
 *       /stats/players/:playerId  → PlayerCareerPage (no team context)
 *       /leagues/:seasonId/teams/:seasonTeamId/players/:playerId → SeasonPlayerPage
 *       /help/*                   → HelpFallbackPage (hands over to the static help site)
 *       /career-stats             → redirect to /stats
 */
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomeRoute /> },
          { path: "game", element: <GameRoute /> },
          {
            path: "game/league/:seasonGameId",
            element: (
              <LazyRoute>
                <LeagueGamePage />
              </LazyRoute>
            ),
          },
          { path: "teams", element: <TeamsRoute /> },
          { path: "teams/new", element: <TeamsRoute /> },
          {
            path: "teams/:teamId/edit",
            element: <TeamsRoute />,
            loader: async ({ params }) => {
              // Only redirect when the :teamId segment is missing entirely.
              // If the team document doesn't exist in the DB, ManageTeamsScreen
              // renders its own "Team not found" state (loading → not-found → loaded).
              if (!params.teamId) return redirect("/teams");
              return null;
            },
          },
          {
            path: "saves",
            element: (
              <LazyRoute>
                <SavesPage />
              </LazyRoute>
            ),
          },
          {
            path: "help/*",
            element: (
              <LazyRoute>
                <HelpFallbackPage />
              </LazyRoute>
            ),
          },
          {
            path: "credits",
            element: (
              <LazyRoute>
                <CreditsPage />
              </LazyRoute>
            ),
          },
          {
            path: "contact",
            element: (
              <LazyRoute>
                <ContactPage />
              </LazyRoute>
            ),
          },
          {
            path: "exhibition/new",
            element: (
              <LazyRoute>
                <ExhibitionSetupPage />
              </LazyRoute>
            ),
          },
          { path: "career-stats", element: <Navigate to="/stats" replace /> },
          {
            path: "stats",
            element: (
              <LazyRoute>
                <CareerStatsPage />
              </LazyRoute>
            ),
          },
          {
            path: "stats/:teamId",
            element: (
              <LazyRoute>
                <CareerStatsPage />
              </LazyRoute>
            ),
          },
          {
            path: "stats/:teamId/players/:playerId",
            element: (
              <LazyRoute>
                <PlayerCareerPage />
              </LazyRoute>
            ),
          },
          {
            path: "stats/players/:playerId",
            element: (
              <LazyRoute>
                <PlayerCareerPage />
              </LazyRoute>
            ),
          },
          {
            path: "leagues",
            loader: resetStaleGamesLoader,
            element: (
              <React.Suspense fallback={null}>
                <LeaguesHubPage />
              </React.Suspense>
            ),
          },
          {
            path: "leagues/new",
            element: (
              <React.Suspense fallback={null}>
                <LeagueSetupWizard />
              </React.Suspense>
            ),
          },
          {
            path: "leagues/:seasonId",
            loader: resetStaleGamesLoader,
            element: (
              <React.Suspense fallback={null}>
                <SeasonHomePage />
              </React.Suspense>
            ),
          },
          {
            path: "leagues/:seasonId/schedule",
            loader: resetStaleGamesLoader,
            element: (
              <React.Suspense fallback={null}>
                <SeasonSchedulePage />
              </React.Suspense>
            ),
          },
          {
            path: "leagues/:seasonId/games/:seasonGameId",
            element: (
              <LazyRoute>
                <SeasonGamePage />
              </LazyRoute>
            ),
          },
          {
            path: "leagues/:seasonId/teams/:seasonTeamId",
            element: (
              <React.Suspense fallback={null}>
                <SeasonTeamPage />
              </React.Suspense>
            ),
          },
          {
            path: "leagues/:seasonId/teams/:seasonTeamId/players/:playerId",
            element: (
              <React.Suspense fallback={null}>
                <SeasonPlayerPage />
              </React.Suspense>
            ),
          },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
