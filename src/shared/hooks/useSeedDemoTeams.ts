import * as React from "react";

import { demoTeamInput } from "@feat/customTeams/generation/demoRoster";
import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { updateDemoTeams } from "@feat/customTeams/storage/updateDemoTeams";
import { appLog } from "@shared/utils/logger";

/**
 * localStorage key used to record that demo teams have been seeded (or should
 * be skipped) in this browser context.  Set after a successful first-launch
 * seed, and pre-populated by E2E test helpers so test contexts never receive
 * the demo teams.
 */
export const DEMO_SEED_DONE_KEY = "ballgame:demoSeedDone";

/** Stored under the key while the teams are being added, in case the app is closed halfway. */
const SEEDING_STARTED = "started";
const SEEDING_DONE = "1";

const readSeedState = (): string | null => {
  try {
    return localStorage.getItem(DEMO_SEED_DONE_KEY);
  } catch {
    // Storage is blocked, for example in private browsing. An empty database is still seeded.
    return null;
  }
};

const writeSeedState = (state: string): void => {
  try {
    localStorage.setItem(DEMO_SEED_DONE_KEY, state);
  } catch {
    /* ignore */
  }
};

/** @returns Whether teams may have been added, here or in another tab at the same time. */
async function seedIfEmpty(): Promise<boolean> {
  const seedState = readSeedState();
  if (seedState === SEEDING_DONE) return false;
  const wasInterrupted = seedState === SEEDING_STARTED;

  // includeArchived: true so installs with only archived teams are not
  // mistakenly treated as "empty" and seeded again.
  const existing = await CustomTeamStore.listCustomTeams({
    withRoster: wasInterrupted,
    includeArchived: true,
  });

  if (existing.length > 0 && !wasInterrupted) {
    // Teams already exist — mark as done so we never check again.
    writeSeedState(SEEDING_DONE);
    return false;
  }
  writeSeedState(SEEDING_STARTED);

  let anyInserted = false;
  let lastError: unknown = null;

  for (const def of DEMO_TEAMS) {
    const saved = existing.find(({ id }) => id === def.demoId);
    if (saved && saved.roster.lineup.length > 0) continue;
    // The user has made a team with this name in the meantime.
    if (!saved && existing.some(({ name }) => name.toLowerCase() === def.name.toLowerCase())) {
      continue;
    }
    const input = demoTeamInput(def);
    try {
      if (saved) {
        // The app was closed after the team was saved and before its players were.
        await CustomTeamStore.updateCustomTeam(def.demoId, { roster: input.roster });
      } else {
        await CustomTeamStore.createCustomTeam(
          input,
          // Deterministic ID so a concurrent tab's attempt to insert the same
          // team produces a predictable RxDB duplicate-primary-key error rather
          // than silently creating two teams with the same name.  The per-team
          // try/catch below handles that error as a graceful skip.
          { id: def.demoId },
        );
      }
      anyInserted = true;
    } catch (err) {
      // Another tab may have already inserted this team during the same
      // first-launch. Treat any per-team failure as a graceful skip so the
      // remaining teams still get inserted.
      appLog.warn(`useSeedDemoTeams: skipped "${def.name}" (already exists or DB error)`, err);
      lastError = err;
    }
  }

  if (lastError === null) {
    writeSeedState(SEEDING_DONE);
  } else if (!anyInserted) {
    // Rethrowing clears _seedPromise, so the next mount tries again.
    throw lastError;
  }
  // Otherwise the next launch checks the teams that are missing and adds them.
  return true;
}

const seededListeners = new Set<() => void>();

/** Calls `listener` once the demo teams have been added or brought up to date. Returns a function that stops that. */
export function onDemoTeamsSeeded(listener: () => void): () => void {
  seededListeners.add(listener);
  return () => {
    seededListeners.delete(listener);
  };
}

/**
 * Module-level in-flight promise — prevents duplicate seeding attempts even
 * when React strict-mode or concurrent rendering mounts RootLayout more than
 * once in the same page load. On rejection the promise is cleared so a
 * subsequent mount can retry the seeding.
 */
let _seedPromise: Promise<void> | null = null;

function getSeedPromise(): Promise<void> {
  if (_seedPromise) return _seedPromise;

  const tellListeners = () => seededListeners.forEach((listener) => listener());
  _seedPromise = seedIfEmpty()
    .then(async (mayHaveTeams) => {
      if (mayHaveTeams) tellListeners();
      if (await updateDemoTeams(CustomTeamStore)) tellListeners();
    })
    .catch((err) => {
      // Clear so the next mount can attempt a retry after a transient failure.
      _seedPromise = null;
      appLog.warn("useSeedDemoTeams: failed to seed demo teams", err);
    });

  return _seedPromise;
}

/**
 * Seeds the demo teams from `DEMO_TEAMS` into the custom-teams collection the
 * first time a brand-new user opens the app (empty IndexedDB). Subsequent calls
 * within the same page load return the same in-flight promise so seeding runs at
 * most once, and the DB count check ensures nothing is added when teams already
 * exist. Demo teams that an earlier version added and nobody changed are then
 * brought up to today's (`updateDemoTeams`). On a transient failure the promise is cleared so the next mount can
 * retry.
 *
 * E2E test helpers suppress seeding by setting the `DEMO_SEED_DONE_KEY`
 * localStorage key via `page.addInitScript` before the page loads, so test
 * contexts always start with an empty teams collection.
 */
export function useSeedDemoTeams(): void {
  React.useEffect(() => {
    getSeedPromise();
  }, []);
}
