/** The part of a stored roster snapshot that the rest and rotation rules read. */
export interface RosterSnapshotV1 {
  pitchers?: { id: string; pitchingRole?: "SP" | "RP" | "SP/RP" }[];
}

/**
 * Resolves a pitcher's effective role from the roster snapshot.
 * 'SP/RP' → 'SP' (SP recovery curve dominates, per spec).
 * Missing role → 'RP' (conservative default).
 */
export function resolveRole(
  playerId: string,
  rosterSnapshot: Record<string, unknown>,
): "SP" | "RP" {
  const snap = rosterSnapshot as RosterSnapshotV1;
  const entry = snap.pitchers?.find((p) => p.id === playerId);
  if (!entry || !entry.pitchingRole) return "RP";
  if (entry.pitchingRole === "SP" || entry.pitchingRole === "SP/RP") return "SP";
  return "RP";
}
