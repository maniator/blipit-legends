/**
 * Keeps a game to this tab until `release` is called or the tab closes. Two tabs playing the same
 * game would write over each other.
 *
 * @returns Null when the game is open in another tab. Browsers without the Web Locks API can't
 * tell, so there it always succeeds.
 */
export function claimGame(gameId: string): Promise<{ release: () => void } | null> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return Promise.resolve({ release: () => {} });
  return new Promise((resolve, reject) => {
    locks
      .request(`ballgame-engine-game:${gameId}`, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null);
        // The lock is held for as long as this promise is pending.
        return new Promise<void>((release) => resolve({ release }));
      })
      .catch(reject);
  });
}
