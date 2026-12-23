/**
 * Custom error types for the custom team storage layer.
 */

/**
 * Thrown when a write is attempted on a team that is currently enrolled in an
 * active league season. Use a sanctioned write context to bypass this guard.
 */
export class CustomTeamLockedError extends Error {
  constructor(readonly teamId: string) {
    super("This team is playing in a league right now. Finish or abandon that season first.");
    this.name = "CustomTeamLockedError";
  }
}
