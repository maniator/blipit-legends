import { SaveStore } from "@feat/saves/storage/saveStore";
import { appLog } from "@shared/utils/logger";

import type { StateSnapshot } from "@storage/types";

/** A hidden game can keep advancing in PiP. Serialize each slot's patches
 * and keep only its newest waiting snapshot, including the original RNG
 * position. Never re-read live state after waiting for an IndexedDB write. */
export function createProgressWriter() {
  const pending = new Map<string, StateSnapshot>();
  let last: { id: string; snapshot: StateSnapshot } | undefined;

  async function write(id: string, snapshot: StateSnapshot) {
    const { state } = snapshot;
    try {
      await SaveStore.updateProgress(id, state.pitchKey, {
        scoreSnapshot: { away: state.score[0], home: state.score[1] },
        inningSnapshot: { inning: state.inning, atBat: state.atBat },
        stateSnapshot: snapshot,
      });
    } catch (err) {
      if (last?.snapshot === snapshot) last = undefined;
      appLog.error("useRxdbGameSync: failed to update progress", err);
    }
    const next = pending.get(id);
    if (next && next !== snapshot) void write(id, next);
    else pending.delete(id);
  }

  return (id: string, snapshot: StateSnapshot) => {
    // visibilitychange, pagehide and freeze can describe the same command.
    if (
      last?.id === id &&
      last.snapshot.state === snapshot.state &&
      last.snapshot.rngState === snapshot.rngState &&
      last.snapshot.playByPlay === snapshot.playByPlay &&
      last.snapshot.managerControls === snapshot.managerControls &&
      last.snapshot.managerInput === snapshot.managerInput
    )
      return;
    last = { id, snapshot };
    const busy = pending.has(id);
    pending.set(id, snapshot);
    if (!busy) void write(id, snapshot);
  };
}
