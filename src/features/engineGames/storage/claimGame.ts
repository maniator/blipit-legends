/** Long enough for this tab to let go of a game that it has just left. */
export const CLAIM_WAIT_MS = 500;

export interface GameClaim {
  /** Resolves once the game can be claimed again. */
  release: () => Promise<void>;
}

/**
 * Keeps a game to this tab until `release` is called or the tab closes. Two tabs playing the same
 * game would write over each other.
 *
 * @returns Null when the game stays open elsewhere. Browsers without the Web Locks API can't
 * tell, so there it always succeeds.
 */
export async function claimGame(gameId: string): Promise<GameClaim | null> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return { release: async () => {} };

  const waiting = new AbortController();
  const timer = setTimeout(() => waiting.abort(), CLAIM_WAIT_MS);
  let letGo = () => {};
  const untilReleased = new Promise<void>((resolve) => (letGo = resolve));
  let request: Promise<unknown> = Promise.resolve();
  try {
    await new Promise<void>((granted, reject) => {
      request = locks.request(`ballgame-engine-game:${gameId}`, { signal: waiting.signal }, () => {
        granted();
        // The lock is held for as long as this promise is pending.
        return untilReleased;
      });
      request.catch(reject);
    });
  } catch (err) {
    if (waiting.signal.aborted) return null;
    throw err;
  } finally {
    clearTimeout(timer);
  }
  return {
    release: async () => {
      letGo();
      await request;
    },
  };
}
