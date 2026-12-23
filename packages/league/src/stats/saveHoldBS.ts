/**
 * SV/HLD/BS eligibility rules engine for a single team's pitcher appearances in one game.
 *
 * Extracted from pitcherGameStats.ts so each module stays under the ~200-line target.
 *
 * Rules summary:
 *  SAVE (SV)         — finishing relief pitcher (i !== 0) on the winning team who isn't the winning
 *                       pitcher, did not blow the lead, and either entered with a lead ≤ 3 runs
 *                       and got ≥ 3 outs, or entered with the tying run on base, at bat or on
 *                       deck, or pitched three innings.
 *  HOLD (HLD)        — non-closing relief pitcher (i !== 0, i !== finisher) on the winning team,
 *                       who isn't the winning pitcher, entered in a save situation, ≥ 1 out
 *                       pitched, left lead intact.
 *  BLOWN SAVE (BS)   — any relief pitcher who entered in a save situation and allowed the tying
 *                       or go-ahead run.  0-out appearances are still eligible for BS.
 *
 * The tying run and the three innings count only where the log says how many runners were on base
 * (`runnersOnEntry`), and the winning pitcher only where it is known who that is.
 */

import type { PitcherOuting } from "./types";

/** Per-pitcher SV/HLD/BS totals for one game. */
export type SaveHoldBSResult = Record<string, { saves: number; holds: number; blownSaves: number }>;

/**
 * Determines which pitchers earn SV, HLD, or BS for a single team's pitcher log.
 *
 * @param entries  - Pitcher log entries for ONE team (the pitching team).
 * @param teamWon  - Whether this team won the game.
 * @param teamIdx  - 0 = away team's pitchers, 1 = home team's pitchers.
 * @param winnerId - The winning pitcher, who gets neither a save nor a hold.
 */
export function computeSaveHoldBS(
  entries: PitcherOuting[],
  teamWon: boolean,
  teamIdx: 0 | 1,
  winnerId?: string,
): SaveHoldBSResult {
  const result: SaveHoldBSResult = {};

  const getOrCreate = (id: string) => {
    if (!result[id]) result[id] = { saves: 0, holds: 0, blownSaves: 0 };
    return result[id];
  };

  // The "finishing pitcher" is the last entry with outsPitched > 0.
  // Used to distinguish SV candidates from HLD candidates.
  let finisherIdx = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].outsPitched > 0) {
      finisherIdx = i;
      break;
    }
  }

  // Iterate ALL entries (including 0-out appearances) so that a pitcher who
  // enters in a save situation and gives up runs without recording an out
  // still receives a Blown Save.
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const r = getOrCreate(entry.pitcherId);

    // Score when pitcher entered — compute their team's lead at entry.
    const [awayOnEntry, homeOnEntry] = entry.scoreOnEntry;
    const teamScoreOnEntry = teamIdx === 0 ? awayOnEntry : homeOnEntry;
    const oppScoreOnEntry = teamIdx === 0 ? homeOnEntry : awayOnEntry;
    const leadOnEntry = teamScoreOnEntry - oppScoreOnEntry;

    const { runnersOnEntry } = entry;
    // The tying run on base, at bat or on deck.
    const isTyingRunNear = runnersOnEntry !== undefined && leadOnEntry - runnersOnEntry <= 2;
    const isLongFinish =
      runnersOnEntry !== undefined && i === finisherIdx && entry.outsPitched >= 9;
    const isSaveSituation = leadOnEntry > 0 && (leadOnEntry <= 3 || isTyingRunNear || isLongFinish);

    if (!isSaveSituation) continue;

    // Did this pitcher blow the save? (give up tying/go-ahead run while pitching)
    // Where that wasn't written down, enough runs to catch up count. That is wrong when the
    // pitcher's own team scored in the meantime.
    const blew = entry.gaveUpLead ?? entry.runsAllowed >= leadOnEntry;

    if (blew) {
      // A long finish is no save situation until it is over.
      if (leadOnEntry <= 3 || isTyingRunNear) r.blownSaves++;
      // A blown-save pitcher cannot also get a hold.
      continue;
    }

    // SV and HLD require at least 1 out recorded, by somebody else than the winner.
    if (entry.outsPitched === 0 || entry.pitcherId === winnerId) continue;

    // Pitcher held the lead — check for Save vs Hold.
    // The finishing pitcher can only receive a Save (never a Hold).
    // The starter (i === 0) never receives a Save or Hold — only relief pitchers qualify.
    if (i === finisherIdx && teamWon && i !== 0) {
      // Relief finishing pitcher of the winning team in a save situation.
      if (entry.outsPitched >= 3 || isTyingRunNear) {
        r.saves++;
      }
      // Finisher with < 3 outs and the tying run far away: no save, no hold.
    } else if (i !== finisherIdx && i !== 0 && teamWon) {
      // Relief pitcher (not the starter, not the finisher) who preserved a lead for the winning team.
      r.holds++;
    }
  }

  // Enforce SV/HLD mutual exclusivity: a pitcher who earns a Save cannot also have a Hold.
  // This can occur when the same pitcher pitches multiple stints — once as middle relief (HLD)
  // and once as the finishing pitcher (SV). The Save takes precedence.
  for (const r of Object.values(result)) {
    if (r.saves > 0 && r.holds > 0) {
      r.holds = 0;
    }
  }

  return result;
}
