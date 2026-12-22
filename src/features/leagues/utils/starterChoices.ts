import { getPitcherFatigueConstants, selectPitchers } from "@blipit/league";
import type { SeasonPlayerStateRecord } from "@feat/league/storage/types";

import type { BallgameDb } from "@storage/db";
import type { TeamWithRoster } from "@storage/types";

/** A starting pitcher, before a league game. */
export interface StarterChoice {
  id: string;
  name: string;
  /** From 0 to 1. */
  availability: number;
  /** Tired pitchers can't be chosen: today's game wouldn't make them pitch any worse. */
  isRested: boolean;
  /** Whose turn it is, and who starts when nobody is chosen. */
  isNext: boolean;
}

/** A team's starters in roster order. Empty when it has none, or no record of their rest. */
export async function starterChoices(
  db: BallgameDb,
  seasonTeamId: string,
  { roster: { pitchers } }: TeamWithRoster,
  rulesetVersion: number,
): Promise<StarterChoice[]> {
  const docs = await db.seasonPlayerState.find({ selector: { seasonTeamId } }).exec();
  const playerStates = docs.map((doc) => doc.toJSON() as unknown as SeasonPlayerStateRecord);
  const { startingPitcherId } = selectPitchers({
    seasonTeamId,
    rosterSnapshot: { pitchers },
    playerStates,
    rulesetVersion,
  });
  const { spEligibilityThreshold } = getPitcherFatigueConstants(rulesetVersion);
  const stateOf = new Map(playerStates.map((state) => [state.playerId, state]));

  return pitchers.flatMap(({ id, name, pitchingRole }) => {
    const state = stateOf.get(id);
    const isStarter = pitchingRole === "SP" || pitchingRole === "SP/RP";
    if (!state || !isStarter) return [];
    const availability = state.pitcherAvailability;
    return {
      id,
      name,
      availability,
      isRested: availability >= spEligibilityThreshold,
      isNext: id === startingPitcherId,
    };
  });
}
