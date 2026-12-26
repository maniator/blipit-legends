import type { HeadlessGameOutcome } from "@feat/league/sim/runHeadlessGame";

/** Why `simulateGame` left a game without a result, for the player, or null when it has one. */
export const simulationProblem = ({ status }: HeadlessGameOutcome): string | null => {
  switch (status) {
    case "completed":
    case "already_complete":
      return null;
    case "already_claimed":
      return "Game is already being simulated by another process.";
    case "season_over":
      return "This season was abandoned.";
    case "not_found":
      return "Game could not be found.";
  }
};
