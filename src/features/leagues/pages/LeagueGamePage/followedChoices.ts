const FOLLOWED_CHOICES_KEY = "leagueGameChoicesFollowed";

const readFollowed = (): string[] => {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(FOLLOWED_CHOICES_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

/**
 * Whether the choice in this history entry has already started its game. The entry keeps the
 * choice over a reload and over Back and Forward, and following it again would start over.
 *
 * The choice is not taken out of the entry instead, because that is a navigation, which would
 * cancel a Back that the player has just pressed.
 */
export const isChoiceFollowed = (locationKey: string): boolean =>
  readFollowed().includes(locationKey);

export const markChoiceFollowed = (locationKey: string): void => {
  try {
    const followed = [...readFollowed(), locationKey];
    sessionStorage.setItem(FOLLOWED_CHOICES_KEY, JSON.stringify(followed));
  } catch {
    // Without storage, the game that was left is found by its id and continues anyway.
  }
};
