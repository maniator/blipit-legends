import type { ExhibitionGameSetup } from "@storage/types";

type TeamsForGame = Pick<
  ExhibitionGameSetup,
  | "homeTeam"
  | "awayTeam"
  | "homeTeamLabel"
  | "awayTeamLabel"
  | "playerOverrides"
  | "seasonGameId"
  | "umpires"
  | "managers"
  | "timeOfDay"
> & { gameInstanceId?: string };

/** Turns a game setup into the `setTeams` payload that both watched and skipped games start from. */
export const buildSetTeamsPayload = ({
  homeTeam,
  awayTeam,
  homeTeamLabel,
  awayTeamLabel,
  playerOverrides,
  seasonGameId,
  umpires,
  managers,
  timeOfDay,
  gameInstanceId,
}: TeamsForGame) => ({
  teams: [awayTeam, homeTeam] as [string, string],
  teamLabels: [awayTeamLabel, homeTeamLabel] as [string, string],
  playerOverrides: [playerOverrides.away, playerOverrides.home],
  lineupOrder: [playerOverrides.awayOrder, playerOverrides.homeOrder],
  ...(playerOverrides.awayBench !== undefined &&
    playerOverrides.homeBench !== undefined && {
      rosterBench: [playerOverrides.awayBench, playerOverrides.homeBench],
    }),
  ...(playerOverrides.awayPitchers !== undefined &&
    playerOverrides.homePitchers !== undefined && {
      rosterPitchers: [playerOverrides.awayPitchers, playerOverrides.homePitchers],
    }),
  ...(playerOverrides.awayHandedness !== undefined &&
    playerOverrides.homeHandedness !== undefined && {
      handednessByTeam: [playerOverrides.awayHandedness, playerOverrides.homeHandedness],
    }),
  ...(playerOverrides.startingPitcherIdx !== undefined && {
    startingPitcherIdx: playerOverrides.startingPitcherIdx,
  }),
  umpires,
  managers,
  timeOfDay,
  // A season game keeps one id however it is played, so its career stats count once.
  gameInstanceId: seasonGameId ?? gameInstanceId,
});
