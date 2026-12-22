/** The part of a stored roster snapshot that the rest and rotation rules read. */
export interface RosterSnapshotV1 {
  pitchers?: { id: string; pitchingRole?: "SP" | "RP" | "SP/RP" }[];
}

/** How many pitchers take turns starting for a team that has no starters. */
const ROTATION_WITHOUT_STARTERS = 5;

const isStarter = ({ pitchingRole }: { pitchingRole?: string }): boolean =>
  pitchingRole === "SP" || pitchingRole === "SP/RP";

/**
 * Resolves a pitcher's effective role from the roster snapshot.
 * 'SP/RP' → 'SP' (SP recovery curve dominates, per spec).
 * Missing role → 'RP' (conservative default), unless the team has no starter at all. Its first
 * pitchers take turns then, because otherwise the first one would start every game.
 */
export function resolveRole(
  playerId: string,
  rosterSnapshot: Record<string, unknown>,
): "SP" | "RP" {
  const snap = rosterSnapshot as RosterSnapshotV1;
  const pitchers = snap.pitchers ?? [];
  const starters = pitchers.some(isStarter)
    ? pitchers.filter(isStarter)
    : pitchers.slice(0, ROTATION_WITHOUT_STARTERS);
  return starters.some((p) => p.id === playerId) ? "SP" : "RP";
}
