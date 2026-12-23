import { parseTeamJersey, parseTeamLogo } from "@blipit/league";
import { appLog } from "@shared/utils/logger";
import { parseTeamColors } from "@shared/utils/teamColors";

import type { BallgameDb } from "@storage/db";
import { generatePlayerId } from "@storage/generateId";
import type { TeamPlayer, TeamWithRoster, UpdateCustomTeamInput } from "@storage/types";

import { type ImportPlayerResult } from "./customTeamExportBundles";
import { resolvePlayerConflict } from "./customTeamIdentity";
import { withNameLowercase } from "./customTeamNameIndex";
import { removeTeamPlayerRecords, writePlayerRecords } from "./customTeamPlayerDocs";
import {
  DEFAULT_BATTING_STAMINA,
  DEFAULT_PITCHING_STAMINA,
  pinFielding,
  sanitizePlayer,
} from "./customTeamSanitizers";

const DEFAULT_BATTER_POSITION = "DH";
const DEFAULT_PITCHER_POSITION = "RP";
const DEFAULT_HANDEDNESS = "R" as const;

/**
 * Returned by `importPlayerIntoTeam` when the player's role does not match the target
 * section (e.g. a pitcher placed in "lineup"/"bench", or a non-pitcher in "pitchers").
 * Callers (e.g. `CustomTeamStore.importPlayer`) should convert this to an appropriate
 * error — it represents an API contract violation, not a user-facing conflict.
 */
export type ImportPlayerSectionMismatchResult = {
  status: "sectionMismatch";
  message: string;
};

function normalizeImportedPlayer(
  player: TeamPlayer,
  section: "lineup" | "bench" | "pitchers",
): TeamPlayer {
  const isPitcher = player.role === "pitcher";

  // Cast to unknown for runtime type-narrowing of untrusted import data.
  // Position is only backfilled when it is absent (undefined) or empty string.
  // Non-string, non-empty values (e.g. a number) are passed through unchanged so
  // sanitizePlayer receives them and generates a descriptive type error rather than
  // silently replacing the value.
  const positionRaw = player.position as unknown;
  const isBackfillCase = positionRaw === undefined || positionRaw === "";
  const rawTrimmed =
    typeof positionRaw === "string" && positionRaw.trim() !== "" ? positionRaw.trim() : undefined;
  const normalizedPitcherPosition =
    player.role === "pitcher" && player.pitchingRole === "SP" ? "SP" : DEFAULT_PITCHER_POSITION;

  let normalizedPosition: unknown;
  if (isBackfillCase) {
    normalizedPosition =
      isPitcher || section === "pitchers" ? normalizedPitcherPosition : DEFAULT_BATTER_POSITION;
  } else if (rawTrimmed === "P" && (isPitcher || section === "pitchers")) {
    // Legacy "P" → normalize to an editor-compatible value.
    normalizedPosition = normalizedPitcherPosition;
  } else {
    // Pass through as-is (including non-string values so sanitizePlayer can reject them).
    normalizedPosition = positionRaw;
  }
  const normalizedHandedness =
    player.handedness === undefined ? DEFAULT_HANDEDNESS : player.handedness;

  if (isPitcher) {
    const pitching =
      typeof player.pitching === "object" && player.pitching !== null ? player.pitching : undefined;
    return {
      ...player,
      // Cast needed: normalizedPosition may be a non-string value from untrusted import data;
      // sanitizePlayer will validate and reject it with a descriptive error if so.
      position: normalizedPosition as string,
      handedness: normalizedHandedness,
      // Only backfill stamina when the pitching block exists; otherwise leave it
      // untouched so sanitizePlayer produces the correct descriptive error.
      ...(pitching !== undefined && {
        pitching: {
          ...pitching,
          stamina: pitching.stamina === undefined ? DEFAULT_PITCHING_STAMINA : pitching.stamina,
        },
      }),
    };
  }

  const batting =
    typeof player.batting === "object" && player.batting !== null ? player.batting : undefined;
  return {
    ...player,
    // Cast needed: see note above for position.
    position: normalizedPosition as string,
    handedness: normalizedHandedness,
    // Only backfill stamina when the batting block exists; otherwise leave it
    // untouched so sanitizePlayer produces the correct descriptive error.
    ...(batting !== undefined && {
      batting: {
        ...batting,
        stamina: batting.stamina === undefined ? DEFAULT_BATTING_STAMINA : batting.stamina,
      },
    }),
  };
}

/**
 * Orchestrates the upsert of a single team and its player docs during an import.
 * Stores the team doc with empty embedded roster arrays (players live in the
 * `players` collection), then upserts all player docs and removes any stale ones.
 * On failure, rolls back the team upsert so no empty-roster team is left behind.
 */
export async function orchestrateTeamImport(
  db: BallgameDb,
  team: TeamWithRoster,
  rosterSchemaVersion: number,
): Promise<void> {
  const {
    colors: importedColors,
    logo: importedLogo,
    jersey: importedJersey,
    ...withoutLooks
  } = team;
  const colors = parseTeamColors(importedColors);
  const logo = parseTeamLogo(importedLogo);
  const jersey = parseTeamJersey(importedJersey);
  const teamDoc: TeamWithRoster = {
    // Older export files have no `nameLowercase`; without it the team is hidden from lists.
    ...withNameLowercase(withoutLooks),
    // Colors that can't be read are left out, so the team wears its automatic ones.
    ...(colors && { colors }),
    ...(logo && { logo }),
    ...(jersey && { jersey }),
    roster: { schemaVersion: rosterSchemaVersion, lineup: [], bench: [], pitchers: [] },
  };
  await db.teams.upsert(teamDoc);
  try {
    // Run the same strict sanitizer used by create/update so imported players
    // must include required identity/stat fields and valid role-specific stats.
    const sanitizeImported = (
      p: TeamPlayer,
      section: "lineup" | "bench" | "pitchers",
      index: number,
    ): TeamPlayer => sanitizePlayer(normalizeImportedPlayer(p, section), { section, index });
    const clampedRoster = {
      ...team.roster,
      lineup: team.roster.lineup.map((p, i) => sanitizeImported(p, "lineup", i)),
      bench: (team.roster.bench ?? []).map((p, i) => sanitizeImported(p, "bench", i)),
      pitchers: team.roster.pitchers.map((p, i) => sanitizeImported(p, "pitchers", i)),
    };
    const newDocIds = await writePlayerRecords(db, team.id, clampedRoster);
    await removeTeamPlayerRecords(db, team.id, newDocIds);
  } catch (err) {
    // Roll back the team doc AND any player docs that were partially written,
    // so no orphaned players (pointing at a non-existent teamId) are left behind.
    await Promise.all([
      db.teams
        .findOne(team.id)
        .exec()
        .then((d) => d?.remove())
        .catch((rollbackErr) => {
          appLog.warn(
            `[importCustomTeams] rollback (team doc) failed for team ${team.id}:`,
            rollbackErr,
          );
        }),
      removeTeamPlayerRecords(db, team.id).catch((rollbackErr) => {
        appLog.warn(
          `[importCustomTeams] rollback (player docs) failed for team ${team.id}:`,
          rollbackErr,
        );
      }),
    ]);
    throw err;
  }
}

/**
 * Performs the cross-team identity check and roster-append for a single-player import.
 * Extracted from `CustomTeamStore.importPlayer` to keep the store method thin.
 *
 * @param db - Live DB instance (used for conflict resolution).
 * @param options.player - The parsed, sig-stripped player to import.
 * @param options.targetTeamId - ID of the team to import into.
 * @param options.targetTeam - Fully-hydrated target team doc (roster already populated).
 * @param options.section - Roster slot to append the player to.
 * @param options.updateFn - Callback that persists roster updates (injected to avoid coupling
 *   this pure orchestration function to the store's `this`).
 */
export interface ImportPlayerIntoTeamOptions {
  player: TeamPlayer;
  targetTeamId: string;
  targetTeam: TeamWithRoster;
  section: "lineup" | "bench" | "pitchers";
  updateFn: (id: string, updates: UpdateCustomTeamInput) => Promise<void>;
}

export async function importPlayerIntoTeam(
  db: BallgameDb,
  { player, targetTeamId, targetTeam, section, updateFn }: ImportPlayerIntoTeamOptions,
): Promise<ImportPlayerResult | ImportPlayerSectionMismatchResult> {
  // Role ↔ section consistency guard.
  // The pitchers section must only hold pitcher-role players; lineup and bench must
  // not contain pitchers. Return a typed error rather than throwing so callers can
  // decide how to surface the violation (e.g. the store converts it to a thrown Error).
  const playerIsPitcher = player.role === "pitcher";
  if (section === "pitchers" && !playerIsPitcher) {
    return {
      status: "sectionMismatch",
      message: `Cannot import a non-pitcher player into the pitchers section.`,
    };
  }
  if ((section === "lineup" || section === "bench") && playerIsPitcher) {
    return {
      status: "sectionMismatch",
      message: `Cannot import a pitcher-role player into the ${section} section.`,
    };
  }

  // Cross-team identity check
  const conflictResult = await resolvePlayerConflict(db, player.id, targetTeamId);
  if (conflictResult.status === "conflict") {
    return {
      status: "conflict",
      conflictingTeamId: conflictResult.conflictingTeamId,
      conflictingTeamName: conflictResult.conflictingTeamName,
    };
  }
  if (conflictResult.status === "alreadyOnThisTeam") {
    return { status: "alreadyOnThisTeam" };
  }

  // Append to the target section and persist.
  const allTargetIds = new Set([
    ...targetTeam.roster.lineup.map((p) => p.id),
    ...(targetTeam.roster.bench ?? []).map((p) => p.id),
    ...targetTeam.roster.pitchers.map((p) => p.id),
  ]);
  const playerToInsert: TeamPlayer = allTargetIds.has(player.id)
    ? { ...pinFielding(player), id: generatePlayerId() }
    : player;
  const currentSection =
    section === "lineup"
      ? targetTeam.roster.lineup
      : section === "bench"
        ? (targetTeam.roster.bench ?? [])
        : targetTeam.roster.pitchers;
  const updatedSection = [...currentSection, playerToInsert];
  await updateFn(targetTeamId, {
    roster: {
      lineup: section === "lineup" ? updatedSection : targetTeam.roster.lineup,
      bench: section === "bench" ? updatedSection : (targetTeam.roster.bench ?? []),
      pitchers: section === "pitchers" ? updatedSection : targetTeam.roster.pitchers,
    },
  });

  const saved = await db.players.findOne(playerToInsert.id).exec();
  const savedTeam = await db.teams.findOne(targetTeamId).exec();
  return {
    status: "success",
    finalLocalId: playerToInsert.id,
    jerseyNumber: saved?.jerseyNumber ?? undefined,
    updatedAt: savedTeam?.updatedAt,
  };
}
