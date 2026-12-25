/**
 * Ruleset version registry for League Mode.
 *
 * Bump CURRENT_RULESET_VERSION whenever the core rules (pitcher fatigue curves,
 * eligibility thresholds, sim parameters) change in a way that would affect
 * season outcomes. Old seasons continue using the ruleset version they were
 * created with; new seasons start at CURRENT_RULESET_VERSION.
 */

/** From this version on, every team hosts as many series as it visits, give or take one. */
export const EVEN_HOME_GAMES_RULESET = 2;

/** From this version on, teams with the same record are put in order by the games between them. */
export const HEAD_TO_HEAD_RULESET = 3;

/** From this version on, player height and weight influence gameplay. */
export const MEASUREMENT_EFFECTS_RULESET = 4;

/** From this version on, body shape contributes to estimated weight. */
export const BODY_WEIGHT_RULESET = 5;

/** From this version on, one seed decides everything random about a season. See seasonSeed.ts. */
export const REPEATABLE_SEASON_RULESET = 6;

/** The ruleset version that will be used for all newly created seasons. */
export const CURRENT_RULESET_VERSION = REPEATABLE_SEASON_RULESET;
