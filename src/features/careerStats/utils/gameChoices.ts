/**
 * The parts a career falls into, for the season tables and for the picker of games: every league
 * with its seasons, their playoffs, and exhibitions.
 */
import { seasonLineOf, seasonsOfSameLeague, summarizeGames, type TeamGame } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";

import type { TeamCareerSummary } from "@storage/types";

export const ALL_GAMES = "all";
export const LEAGUE_GAMES = "league";
export const PLAYOFF_GAMES = "playoffs";
export const EXHIBITION_GAMES = "exhibitions";
/** League games whose season isn't stored any more, as after importing only a career history. */
export const OLDER_LEAGUE_GAMES = "older";

export const seasonChoice = (seasonId: string): string => `season:${seasonId}`;
export const playoffsChoice = (seasonId: string): string => `playoffs:${seasonId}`;
const leagueChoice = (firstSeasonId: string): string => `league:${firstSeasonId}`;

/** Some of a career's games, as one row of a table or one choice of the picker. */
export interface GamePart {
  /** Stands in the address, as `?games=`. */
  key: string;
  /** Beside the name of its league. */
  label: string;
  /** On its own. */
  fullName: string;
  /** What there is to say about it, such as "Champions". */
  note?: string;
  games: TeamGame[];
}

export interface SeasonPart extends GamePart {
  season: SeasonRecord;
  isChampion: boolean;
  playoffs: GamePart | null;
}

export interface LeaguePart {
  key: string;
  name: string;
  /** All of the league's regular seasons. */
  whole: GamePart;
  /** Oldest first. */
  seasons: SeasonPart[];
}

export interface CareerParts {
  all: GamePart;
  /** Every regular season of every league. Null without any. */
  league: GamePart | null;
  playoffs: GamePart | null;
  exhibitions: GamePart | null;
  older: GamePart | null;
  /** The one that played last comes first. */
  leagues: LeaguePart[];
}

const partOf = (
  key: string,
  label: string,
  games: TeamGame[],
  rest: Partial<GamePart> = {},
): GamePart | null => (games.length === 0 ? null : { key, label, fullName: label, games, ...rest });

const dayOf = (time: number): string =>
  new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Adds the day it began to every name that stands there more than once. */
const tellApart = <T extends { createdAt: number }>(items: T[], nameOf: (item: T) => string) => {
  const names = items.map(nameOf);
  return new Map(
    items.map((item, i) => {
      const isTwin = names.filter((name) => name === names[i]).length > 1;
      return [item, isTwin ? `${names[i]} (${dayOf(item.createdAt)})` : names[i]];
    }),
  );
};

/** "Season 2", or the name that the player gave the season. */
const labelOf = (season: SeasonRecord): string => {
  const { number } = seasonLineOf(season);
  const isNumbered = season.name.toLowerCase().endsWith(`season ${number}`);
  return number === 1 || isNumbered ? `Season ${number}` : season.name;
};

const noteOf = ({ status }: SeasonRecord, isChampion: boolean, isInPlayoffs: boolean) => {
  if (status === "active") return "Playing now";
  if (status === "abandoned") return "Abandoned";
  if (isChampion) return "Champions";
  return isInPlayoffs ? "In the playoffs" : undefined;
};

export function careerParts(
  games: TeamGame[],
  seasons: SeasonRecord[],
  seasonTeams: Pick<SeasonTeamRecord, "id">[],
): CareerParts {
  const teamEntries = new Set(seasonTeams.map(({ id }) => id));
  const lastPlayed = (part: GamePart) => part.games.at(-1)!.playedAt;

  const firstSeasonIds = new Set(seasons.map((season) => seasonLineOf(season).firstSeasonId));
  const leagues = [...firstSeasonIds].map((firstSeasonId) => {
    const ordered = seasonsOfSameLeague({ id: firstSeasonId }, seasons);
    return { firstSeasonId, ordered, createdAt: ordered[0].createdAt, name: ordered[0].name };
  });
  const leagueNames = tellApart(leagues, ({ name }) => name);

  const leagueParts = leagues.flatMap((league): LeaguePart[] => {
    const name = leagueNames.get(league)!;
    const labels = tellApart(league.ordered, labelOf);
    const parts = league.ordered.flatMap((season): SeasonPart[] => {
      const own = games.filter(({ seasonId }) => seasonId === season.id);
      if (own.length === 0) return [];
      const label = labels.get(season)!;
      const fullName = `${name}, ${label}`;
      const isChampion =
        season.status === "complete" && teamEntries.has(season.championTeamId ?? "");
      const inPlayoffs = own.filter(({ kind }) => kind === "playoffs");
      return [
        {
          key: seasonChoice(season.id),
          label,
          fullName,
          note: noteOf(season, isChampion, inPlayoffs.length > 0),
          games: own.filter(({ kind }) => kind === "season"),
          season,
          isChampion,
          playoffs: partOf(playoffsChoice(season.id), "Playoffs", inPlayoffs, {
            fullName: `${fullName}, playoffs`,
          }),
        },
      ];
    });
    const whole = partOf(
      leagueChoice(league.firstSeasonId),
      "All seasons",
      parts.flatMap((part) => part.games),
      { fullName: `${name}, all seasons` },
    );
    return whole ? [{ key: league.firstSeasonId, name, whole, seasons: parts }] : [];
  });

  const ofKind = (kind: TeamGame["kind"]) => games.filter((game) => game.kind === kind);
  return {
    all: { key: ALL_GAMES, label: "All games", fullName: "All games", games },
    league: partOf(LEAGUE_GAMES, "League games", ofKind("season")),
    playoffs: partOf(PLAYOFF_GAMES, "Playoffs", ofKind("playoffs")),
    exhibitions: partOf(EXHIBITION_GAMES, "Exhibitions", ofKind("exhibition")),
    older: partOf(
      OLDER_LEAGUE_GAMES,
      "Older league games",
      ofKind("season").filter(({ seasonId }) => seasonId === null),
      { note: "Their season isn't on this device" },
    ),
    leagues: leagueParts.sort((a, b) => lastPlayed(b.whole) - lastPlayed(a.whole)),
  };
}

/** Every part that can be picked. */
export const allParts = (parts: CareerParts): GamePart[] =>
  [
    parts.all,
    parts.league,
    parts.playoffs,
    parts.exhibitions,
    parts.older,
    ...parts.leagues.flatMap(({ whole, seasons }) => [
      whole,
      ...seasons.flatMap((season) => [season, season.playoffs]),
    ]),
  ].filter((part): part is GamePart => part !== null);

/** Whether there is anything to choose between. */
export const hasChoice = (parts: CareerParts): boolean =>
  [
    parts.playoffs,
    parts.exhibitions,
    parts.older,
    ...parts.leagues.flatMap((l) => l.seasons),
  ].filter(Boolean).length > 1;

/** W-L record and runs, with ties counted as half a win, as in the standings. */
export const recordOf = (games: TeamGame[]): TeamCareerSummary => {
  const summary = summarizeGames(games);
  const { wins, ties, gamesPlayed } = summary;
  return { ...summary, winPct: gamesPlayed === 0 ? 0 : (wins + ties / 2) / gamesPlayed };
};

export const winsAndLosses = ({
  wins,
  losses,
  ties,
}: Pick<TeamCareerSummary, "wins" | "losses" | "ties">): string =>
  [wins, losses, ...(ties > 0 ? [ties] : [])].join("-");
