import { parseTeamJersey, parseTeamLogo } from "@blipit/league";

import type { CreateCustomTeamInput, TeamRecord } from "@storage/types";

import { requireTeamColors, sanitizeAbbreviation } from "./customTeamSanitizers";
import { buildTeamFingerprint } from "./customTeamSignatures";

const SCHEMA_VERSION = 1;

/**
 * Builds a new `TeamRecord` (v1 schema) from already-validated input fields.
 * Pure function — no DB side-effects. `roster` is never embedded in the team
 * doc; players live in the dedicated `players` collection.
 * `input.name` must already be validated (non-empty, trimmed) by the caller.
 * Called by `createCustomTeam` in the store after name uniqueness is confirmed.
 */
export function buildNewTeamDoc(input: CreateCustomTeamInput, id: string): TeamRecord {
  const now = new Date().toISOString();
  const sanitizedAbbrev =
    input.abbreviation !== undefined ? sanitizeAbbreviation(input.abbreviation) : undefined;
  const logo = parseTeamLogo(input.logo);
  const jersey = parseTeamJersey(input.jersey);
  const doc: TeamRecord = {
    id,
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    name: input.name,
    nameLowercase: input.name.toLowerCase(),
    ...(sanitizedAbbrev !== undefined && { abbreviation: sanitizedAbbrev }),
    ...(input.nickname !== undefined && { nickname: input.nickname }),
    ...(input.city !== undefined && { city: input.city }),
    ...(input.slug !== undefined && { slug: input.slug }),
    ...(input.colors !== undefined && { colors: requireTeamColors(input.colors) }),
    ...(logo && { logo }),
    ...(jersey && { jersey }),
    metadata: {
      ...(input.metadata?.notes !== undefined && { notes: input.metadata.notes }),
      ...(input.metadata?.tags !== undefined && { tags: input.metadata.tags }),
      archived: input.metadata?.archived ?? false,
    },
    ...(input.statsProfile !== undefined && { statsProfile: input.statsProfile }),
    ...(input.autogen !== undefined && { autogen: input.autogen }),
  };
  doc.fingerprint = buildTeamFingerprint(doc);
  return doc;
}
