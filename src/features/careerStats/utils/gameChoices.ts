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

export const OLDER_PLAYOFF_GAMES = "older-playoffs";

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
  /** All of the league's regular seasons. Without games for someone who was only in playoffs. */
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
  /** The same for playoffs. They are among `playoffs` too. */
  olderPlayoffs: GamePart | null;
  /** The one that played last comes first. */
  leagues: LeaguePart[];
}

/** Null without games. */
const partOf = (
  part: Omit<GamePart, "fullName"> & Partial<Pick<GamePart, "fullName">>,
): GamePart | null => (part.games.length === 0 ? null : { fullName: part.label, ...part });

const dayOf = (time: number): string =>
  new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const minuteOf = (time: number): string =>
  `${dayOf(time)}, ${new Date(time).toLocaleTimeString("en-US", { timeStyle: "short" })}`;

/** Adds the day it began, and the time if need be, to every name that is there more than once. */
const tellApart = <T extends { createdAt: number }>(items: T[], nameOf: (item: T) => string) => {
  const isTwinIn = (names: string[], i: number) =>
    names.filter((name) => name === names[i]).length > 1;
  const names = items.map(nameOf);
  const dated = items.map(({ createdAt }, i) =>
    isTwinIn(names, i) ? `${names[i]} (${dayOf(createdAt)})` : names[i],
  );
  return new Map(
    items.map((item, i) => [
      item,
      isTwinIn(dated, i) ? `${names[i]} (${minuteOf(item.createdAt)})` : dated[i],
    ]),
  );
};

/** What a league is called: like its first season, also when only a later one is known. */
const leagueNameOf = (season: SeasonRecord): string => {
  const { number } = seasonLineOf(season);
  if (number === 1) return season.name;
  const name = season.name
    .replace(new RegExp(` · season ${number}$`, "i"), "")
    .replace(new RegExp(`(\\bseason) ${number}$`, "i"), "$1");
  return name || season.name;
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

const OLDER_NOTE = "Their season isn't on this device";
const isOfNoSeason = ({ seasonId }: TeamGame): boolean => seasonId === null;

interface Career {
  /** Oldest first. */
  games: TeamGame[];
  seasons: SeasonRecord[];
  /** The entries of the team in those seasons. Of a player, the team they were on. */
  seasonTeams: Pick<SeasonTeamRecord, "id">[];
  /** The seasons in which the team, if not the player, was in the playoffs. */
  playoffSeasonIds: ReadonlySet<string>;
}

export function careerParts({
  games,
  seasons,
  seasonTeams,
  playoffSeasonIds,
}: Career): CareerParts {
  const teamEntries = new Set(seasonTeams.map(({ id }) => id));
  const lastPlayed = ({ seasons: own }: LeaguePart) =>
    Math.max(
      ...own
        .flatMap(({ games: g, playoffs }) => [...g, ...(playoffs?.games ?? [])])
        .map((g) => g.playedAt),
    );

  const firstSeasonIds = new Set(seasons.map((season) => seasonLineOf(season).firstSeasonId));
  const leagues = [...firstSeasonIds].map((firstSeasonId) => {
    const ordered = seasonsOfSameLeague({ id: firstSeasonId }, seasons);
    return {
      firstSeasonId,
      ordered,
      createdAt: ordered[0].createdAt,
      name: leagueNameOf(ordered[0]),
    };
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
          note: noteOf(season, isChampion, playoffSeasonIds.has(season.id)),
          games: own.filter(({ kind }) => kind === "season"),
          season,
          isChampion,
          playoffs: partOf({
            key: playoffsChoice(season.id),
            label: "Playoffs",
            fullName: `${fullName}, playoffs`,
            games: inPlayoffs,
          }),
        },
      ];
    });
    if (parts.length === 0) return [];
    const whole: GamePart = {
      key: leagueChoice(league.firstSeasonId),
      label: "All seasons",
      fullName: `${name}, all seasons`,
      games: parts.flatMap((part) => part.games),
    };
    return [{ key: league.firstSeasonId, name, whole, seasons: parts }];
  });

  const ofKind = (kind: TeamGame["kind"]) => games.filter((game) => game.kind === kind);
  return {
    all: { key: ALL_GAMES, label: "All games", fullName: "All games", games },
    league: partOf({ key: LEAGUE_GAMES, label: "League games", games: ofKind("season") }),
    playoffs: partOf({ key: PLAYOFF_GAMES, label: "Playoffs", games: ofKind("playoffs") }),
    exhibitions: partOf({
      key: EXHIBITION_GAMES,
      label: "Exhibitions",
      games: ofKind("exhibition"),
    }),
    older: partOf({
      key: OLDER_LEAGUE_GAMES,
      label: "Older league games",
      note: OLDER_NOTE,
      games: ofKind("season").filter(isOfNoSeason),
    }),
    olderPlayoffs: partOf({
      key: OLDER_PLAYOFF_GAMES,
      label: "Older playoffs",
      note: OLDER_NOTE,
      games: ofKind("playoffs").filter(isOfNoSeason),
    }),
    leagues: leagueParts.sort((a, b) => lastPlayed(b) - lastPlayed(a)),
  };
}

export const NO_PARTS: CareerParts = careerParts({
  games: [],
  seasons: [],
  seasonTeams: [],
  playoffSeasonIds: new Set(),
});

/** The seasons whose playoffs any of `games` was in. */
export const playoffSeasonsOf = (games: TeamGame[]): Set<string> =>
  new Set(
    games.flatMap(({ kind, seasonId }) => (kind === "playoffs" && seasonId ? [seasonId] : [])),
  );

/** Every part that can be picked. */
export const allParts = (parts: CareerParts): GamePart[] =>
  [
    parts.all,
    parts.league,
    parts.playoffs,
    parts.exhibitions,
    parts.older,
    parts.olderPlayoffs,
    ...parts.leagues.flatMap(({ whole, seasons }) => [
      whole,
      ...seasons.flatMap((season) => [season, season.playoffs]),
    ]),
  ].filter((part): part is GamePart => part === parts.all || Boolean(part?.games.length));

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
