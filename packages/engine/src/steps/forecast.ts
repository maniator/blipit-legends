import type { Game, Player, PlayerId } from "../contract";
import { armSpeed, playerOf, releaseTime, runSpeed } from "../people";
import { BAG_AT, distance, LEG, READY, runnerTime, throwTime } from "../physics";
import { under } from "../random";
import { LEAD, runningOf } from "./play";
import { batting, fielding, pitcherNow } from "./work";

/** Seconds an average pitch is in the air. */
const pitchFlight = ({ ratings }: Player): number => 17 / (39.5 * (1 + ratings.velocity * 0.002));

/** Seconds that a steal attempt gives the defense besides flight, release and throw. */
const TAKES = 0.993;
/** How much the time to spare differs from one try to the next, in seconds. */
const SPREAD = 0.27;
/**
 * The chance a runner steals the next base: the time an average throw takes against the time an
 * average jump does. The computer and a person go by the same number. No race is run for it, since
 * it is needed before every pitch; `steals.test.ts` holds it to thousands of real ones.
 */
export const stealChance = (game: Game, going: PlayerId): number => {
  const { setup, now } = game;
  const from = now.bases[0]?.id === going ? 1 : 2;
  const pitcher = pitcherNow(game);
  const catcher = playerOf(setup, fielding(game), now.teams[fielding(game)].fielders.C);
  const throws =
    pitchFlight(pitcher) +
    releaseTime("C") +
    throwTime(distance(READY.C, BAG_AT[from === 1 ? 2 : 3]), armSpeed(catcher, "C"));
  const speed = runSpeed(playerOf(setup, batting(game), going));
  const runs = runnerTime(LEG - LEAD[from] - runningOf(game).lead, 0, speed);
  return under((throws + TAKES - runs) / SPREAD);
};
