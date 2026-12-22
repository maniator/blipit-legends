/** The part of a stored roster snapshot that the rest and rotation rules read. */
export interface RosterSnapshotV1 {
  pitchers?: { id: string; pitchingRole?: "SP" | "RP" | "SP/RP" }[];
}

type Pitcher = NonNullable<RosterSnapshotV1["pitchers"]>[number];

const FULL_ROTATION = 5;
/** A smaller staff keeps this many for relief, as long as two are left to take turns. */
const RELIEVERS_KEPT = 2;

/**
 * Who takes turns starting: everybody marked as a starter. Where that is fewer than five, pitchers
 * marked as both fill up the rotation in roster order, and after them the others, because
 * otherwise one or two would start every game, tired.
 */
const rotationOf = (pitchers: readonly Pitcher[]): readonly Pitcher[] => {
  const starters = pitchers.filter((p) => p.pitchingRole === "SP");
  const both = pitchers.filter((p) => p.pitchingRole === "SP/RP");
  const size = Math.min(FULL_ROTATION, Math.max(2, pitchers.length - RELIEVERS_KEPT));
  const others = pitchers.filter((p) => !starters.includes(p) && !both.includes(p));
  return [...starters, ...[...both, ...others].slice(0, Math.max(0, size - starters.length))];
};

/**
 * Resolves a pitcher's effective role from the roster snapshot.
 * In the rotation → 'SP', everybody else → 'RP'.
 */
export function resolveRole(
  playerId: string,
  rosterSnapshot: Record<string, unknown>,
): "SP" | "RP" {
  const snap = rosterSnapshot as RosterSnapshotV1;
  return rotationOf(snap.pitchers ?? []).some((p) => p.id === playerId) ? "SP" : "RP";
}
