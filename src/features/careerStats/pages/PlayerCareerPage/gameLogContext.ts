/** How a player's game lines are shown when they aren't a whole career. */
export type GameLogContext = {
  totalsLabel?: string;
  emptyText?: string;
  /** Names that go before the stored teams, by team ID. A season knows teams that were deleted. */
  teamNames?: ReadonlyMap<string, string>;
  /** The day of the season each game was played on, by game ID. Shown in place of the date. */
  gameDays?: ReadonlyMap<string, number>;
};
