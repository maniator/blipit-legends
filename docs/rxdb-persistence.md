# RxDB Persistence Layer

> Part of the Ballgame reference docs. See the [docs index](README.md) or [`.github/copilot-instructions.md`](../.github/copilot-instructions.md) (Copilot-specific).

## RxDB Persistence Layer (`src/storage/`)

Local-only IndexedDB persistence via **RxDB v17** (`rxdb@17.7.2`). No replication, no sync, no leader election.

### Inactive Dexie foundation

`src/storage/dexieDb.ts` defines a separate, typed Dexie database with the 13 current record tables and a fourteenth table reserved for migration metadata. It is not opened by the app and does not read, copy, migrate, or delete player data. RxDB remains the production storage path; the collection limit still applies. Dexie is pinned to 4.4.2, matching RxDB's dependency.

This is not a migration or a cutover. Before either can ship, the app needs repository and reactive-query parity, a retryable verified copy, recovery and reset support for both databases, and a tested rollback strategy that does not return players to stale data. Old-tab fencing remains unresolved: in an isolated fake-indexeddb and Dexie 4.4.2 probe, an older client closed when a newer database version opened but could reopen and read it. A version bump alone does not fence stale clients. An opening lock does not stop an already-open old tab from writing.

### React integration — `rxdb/plugins/react`

**Provider setup** (`src/features/gameplay/components/Game/index.tsx`):  
`Game` opens the database via `getDb()`, then wraps the game with `<RxDatabaseProvider database={db}>`. Until the database is open it shows a loading screen.

**`useSaveStore` hook** (`src/features/saves/hooks/useSaveStore.ts`):  
Uses `useLiveRxQuery` from `rxdb/plugins/react` to subscribe to the `saves` collection reactively. Exposes stable `useCallback` wrappers for all write operations. Always import from `@feat/saves/hooks/useSaveStore`. Inside the provider, take the list of saves from this hook. `SavesPage` is outside it and calls `SaveStore` directly.

`useSaveStore` **requires `<RxDatabaseProvider>`** in the tree. In component tests mock the entire hook:

```ts
vi.mock("@feat/saves/hooks/useSaveStore", () => ({
  useSaveStore: vi.fn(() => ({ saves: [], createSave: vi.fn(), ... })),
}));
```

### Schema versioning & migration

**Any change to a collection's JSON schema MUST follow this checklist or it will break production for existing users (RxDB DB6 error).**

1. **Bump `version`** in the collection's `RxJsonSchema` (e.g. `version: 1` → `version: 2`).
2. **Add a migration strategy** for the new version in the `migrationStrategies` object passed to `addCollections`. The strategy must be a pure function that accepts an old document and returns a valid new document — it must **never throw**.
3. **Write defensive strategies** — always handle missing or `undefined` fields with a fallback value (`?? default`). Never assume the old document is complete.
4. **Test the upgrade path** — add a unit test that creates a real DB at the old schema version, inserts a legacy document, closes the DB, reopens it with the new code, and asserts all fields survive migration intact. Keep feature migration tests beside the schema, and add old-data compatibility coverage in `src/test/safetyNet/` when the database recording format changes.
5. **Record the database as it is today**, before the change, so the new version is tested against it from then on: its steps are at the top of `e2e/tests/record-database.spec.ts`, which also writes the recording's test. The tests in `src/test/safetyNet/` open each recording and check that each row, team, save, standing and career stat reads the same. Never replace an old recording.
6. **Never change a schema's `properties` or `required` at the same version** — doing so changes the schema hash and causes RxDB to throw DB6 for every existing user. If the change is purely descriptive (adding `title`/`description` annotations) and `additionalProperties: true` is set, it is still a hash change.

```ts
// ✅ Correct: bump version + safe identity strategy
{ version: 2,
  migrationStrategies: {
    2: (oldDoc) => ({ ...oldDoc, newField: oldDoc.newField ?? "default" }),
  }
}

// ❌ Wrong: schema changed but version unchanged — DB6 for all existing users
{ version: 1, /* properties added/changed */ }
```

**When an upgrade fails** (`getDb()` in `src/storage/db.ts`): nothing is deleted. If `initDb()` throws `DB6` (hash mismatch at same version), `COL12` (missing strategy), `DM*` (migration failed), `UPGRADE_STOPPED` (the migration broke off, for example on a full disk) or `NEWER_DATA` (saved by a newer app version, so this one would show nothing), `getDb()` keeps rejecting until the page is reloaded and `getDbUpgradeError()` holds the reason. `RootLayout` then shows `DataUpgradeFailed` instead of the app: try again, download a copy of all records (`src/storage/rawIndexedDb.ts`), or, after a confirmation, erase everything. **No code may delete the database unless the player asks for it.** Every schema change still needs a migration strategy that never throws, because until a fixed version ships the player can't play.

`restartUnfinishedUpgrades` (`src/storage/unfinishedUpgrades.ts`) runs before `addCollections` and makes RxDB start a failed or interrupted upgrade over, whether the fix ships at the same version or a later one. Don't remove it: RxDB would otherwise repeat the old failure forever, or skip the batch that failed and then delete the only complete copy. It empties an unfinished copy only if the version it was copied from still has every record in it, so a corrected strategy runs on all records. Tabs open the database one at a time (`navigator.locks`), so two of them don't upgrade the same data at once. Browsers without that API (Safari before 15.4) have no such protection.

### When the device is full

`src/storage/deviceSpace.ts` notes every write that fails for lack of space, by wrapping the storage in `db.ts`, and is told by `keepInCache` about downloads. Nothing changes for the code that writes: the error is still thrown. The app side is `src/features/space/`: a banner below the pages, a note above a game (a tag on the picture in full screen), the "Free up space" window and the `storage_full` event. A kind of data counts as saved again after the next write to the same collection that works; `isDeviceFull` only tells whether the last write of anything found space. A game that starts on a full device tries every five seconds to make its save, and one that ends there to save its result (`keepTrying`). Show errors of a write with `problemText`, which hides the browser's jargon.

- A full disk is not always a `QuotaExceededError`. `isOutOfSpace` knows the other wordings.
- On a full disk Chrome refuses `caches.delete(name)`. Use `removeCache`, which deletes the files first.
- Reading still works, but deleting a save does not: that is a write too.
- There is no warning beforehand. `navigator.storage.estimate()` does not say how much space is left; Chrome answers what is used plus 10 GB.
- On a disk with nothing left at all, Chrome 159 erased all databases and caches of the site within 2 to 20 seconds, `navigator.storage.persist()` or not. With 2 MB left it erased nothing in a minute. No page can stop that, which is why the window says not to wait. Writes work again afterwards, so `deviceSpace.ts` looks for RxDB's own database, for a minute after a failed write, now and then after others, and whenever the app opens, and says so (`erased`) when it is gone. The game on screen is then stored again (`storeAgain`, or `saveNow` on the new engine). `ballgame:hasDatabase` in localStorage, which Chrome spares, tells that from a first visit. Call `expectNoDatabase` before deleting the database on purpose.
- To try it for real, start Chromium with its profile on a small `tmpfs` and fill that up. The quota override in DevTools does not reach IndexedDB there. `e2e/tests/device-full.spec.ts` makes the writes fail instead.

### Upgrade checklist

Before bumping the `rxdb` version in `package.json`:

1. Recount the collections in `COLLECTION_CONFIGS` in `src/storage/db.ts` and any that are opened later (there are none today). Total must be ≤ the new RxDB version's `NON_PREMIUM_COLLECTION_LIMIT` (13 in 17.7.2; the app currently registers 13, leaving no spare slots).
2. The cap is enforced at runtime in `node_modules/rxdb/dist/esm/rx-collection.js` (`COL23` error) regardless of dev-mode plugin presence; switching storage adapters does NOT bypass it. The cap is also process-wide (a global `OPEN_COLLECTIONS` Set), so a second `RxDatabase` does not help.
3. If the new cap would be exceeded, mitigations (in order of preference): fold collections together, make seldom-used collections lazy-open with `close()` on unmount, only as a last resort consider RxDB Premium (`setPremiumFlag()`).

### Collections

The current 13 collections are registered in `COLLECTION_CONFIGS` in `src/storage/db.ts`. Each schema lives with its feature, in `src/features/*/storage/`. The number below is the RxDB schema version; the `schemaVersion` field inside a document is a separate number.

| Collection          | Purpose                                                                                                                                                                                                                                                                                                                                                         | Schema version |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `saves`             | One header per save game (`SaveRecord`): setup, `progressIdx` and `stateSnapshot` (full game `State` + `rngState`). Starting a new save when there are already three (`MAX_SAVES`) deletes the one played longest ago. Imported saves aren't limited.                                                                                                           | 0              |
| `events`            | Append-only event log (`EventRecord`). One document per game action, keyed `${saveId}:${idx}`.                                                                                                                                                                                                                                                                  | 0              |
| `teams`             | Teams (`TeamRecord`): name, colors and metadata, **without the roster**. v0→v1: optional `activeLeagueIds` and `autogen`; v1→v2: new `autogen` marker shape; v2→v3: optional `colors`, read through `teamColorsOf`; v3→v4: optional `logo`, the picked mascot; v4→v5: optional `logo.hiddenOnUniforms`; v5→v6: optional `jersey`, the picked front and stripes. | 6              |
| `players`           | Players (`PlayerRecord`), keyed by a player ID that stays the same when the player changes teams. `teamId`, `section` and `orderIndex` place the player on a roster; a player without a team has `teamId` `FREE_AGENT_TEAM_ID`. v0→v1: optional `look`: face, body and kit. v1→v2: optional hitter `throwingHand`, left absent for existing players.            | 2              |
| `completedGames`    | Finished games (`CompletedGameRecord`), keyed by `gameInstanceId`, so several saves of the same game share one record.                                                                                                                                                                                                                                          | 0              |
| `batterGameStats`   | Batting stats per player per game (`BatterGameStatRecord`), keyed `${gameId}:${teamId}:${playerId}`.                                                                                                                                                                                                                                                            | 0              |
| `pitcherGameStats`  | Pitching stats per pitcher per game (`PitcherGameStatRecord`), with the same key. Stores counts, such as outs, hits, runs, earned runs, saves, holds and blown saves. ERA, WHIP and innings are worked out from them.                                                                                                                                           | 0              |
| `seasons`           | One per league season (`SeasonRecord`).                                                                                                                                                                                                                                                                                                                         | 0              |
| `seasonTeams`       | One per team in a season (`SeasonTeamRecord`), with its roster as it was when the season began.                                                                                                                                                                                                                                                                 | 0              |
| `seasonGames`       | One per scheduled or played league game (`SeasonGameRecord`).                                                                                                                                                                                                                                                                                                   | 0              |
| `seasonPlayerState` | How tired each pitcher is in a season (`SeasonPlayerStateRecord`), keyed `${seasonId}:${seasonTeamId}:${playerId}`.                                                                                                                                                                                                                                             | 0              |
| `engineGames`       | One game on the new engine (`EngineGameRecord`), from the first pitch to the final result.                                                                                                                                                                                                                                                                      | 0              |
| `engineEvents`      | The events of one finished half inning of such a game (`EngineEventsRecord`), keyed `${gameId}:${inning}:${batting}`.                                                                                                                                                                                                                                           | 0              |

`TeamWithRoster` is a team with its players put back together (`populateRoster`). It is what the app works with. The players are never stored in the team's own record.

### SaveStore API

```ts
SaveStore.createSave(setup: GameSetup, meta?: { name?: string; id?: string }): Promise<string>
SaveStore.appendEvents(saveId: string, events: GameEvent[]): Promise<void>
SaveStore.updateProgress(saveId: string, progressIdx: number, summary?: ProgressSummary): Promise<void>
SaveStore.deleteSave(saveId: string): Promise<void>
SaveStore.listSaves(): Promise<SaveRecord[]>               // most recently updated first
SaveStore.exportRxdbSave(saveId: string): Promise<string>   // FNV-1a signed JSON bundle
SaveStore.importRxdbSave(json: string): Promise<SaveRecord> // verifies signature; both teams must be on this device
```

`exportRxdbSaveV2` and `importRxdbSaveV2` bundle saves, teams and seasons together. No screen uses them yet.

Use `makeSaveStore(getDbFn)` to create an isolated instance for tests.

### Games on the new engine

`src/features/engineGames/` stores them. `engineAdapter/keeper.ts` connects it to the engine, and the `useNewGameKeeper` hook to the screens.

- `SaveStore` lists, deletes, exports and imports the saves of both engines, and its limit of three counts them together. Such a save has `onNewEngine: true` (`engineSaves.ts`). That file is part of the first download, so it must not import the engine.
- A game has one record, which is also its save. `useRxdbGameSync` writes nothing for it.
- `body.app` is what only the app knows: the save's name, the setup with the manager's settings, and `view`, the `State` that the screens showed. It is written with every state, so the two never disagree.
- An answer is stored first and played after that (`answered` and `goOn` in `context/newEngine.ts`).
- A result is stored, counted and only then settled. Finished games and stat rows from this engine have `schemaVersion` 2. Counting holds on to the keeper of the game that ended, because another game may be on screen by then. A game outside a league that was over when the app closed is counted three seconds after the next start (`countFinishedGames.ts`).
- A league game has the id of its scheduled game and `seasonGameId` set, whatever that id looks like. It is on no list of saves and takes the place of none.
  - The season's pages find it by its note in `localStorage` (`seasonGameProgress.ts`), written at every half inning and when the page goes away. `noteKeptEngineGames` writes the note again if only the database has the game.
  - At its end `countLeagueGame` stores the stats and then the result, from which the season moves on. Opening a league page does the same for a game that was over when the app closed (`finishNewEngineGame.ts`).
  - Skipped games aren't stored here: `runHeadlessGame` plays them with `runNewEngineGameSim` and keeps the result and stats, as for the earlier engine.
- When the page goes away, the exact position also goes to `gameLeft` in `sessionStorage`, as for today's games. `openStored` takes whichever of the two is further along, and the other one if that is damaged.
- A game that was left while the device is full is tried again for a minute, every five seconds (`gameSaver.ts`). Opening it again in that minute stores it first.

- `EngineGameStore` creates, keeps, opens, settles and deletes games. `body.game` is what the engine's `saveGame` returned. **Only `openSaved` may look inside its `snapshot`.** Lists and counts use the record's own fields or `body.game.book`.
- A change to the layout of `body` needs no schema version here. It raises `SAVE_FORMAT` in the engine, with an upgrade step in `openSaved`. **Players can save these games now, so every change of meaning needs a new number and an upgrade step.**
- Games with a higher `format` than this app knows are never written to, except to delete them.
- `createGameSaver` stores a game while it is played, at most once a second, and tries again by itself after a failed write. Give it `begin` for a new game. Await its `flush` after an answer and before the result shows. Hand it every `keepUp` result: the half innings it closed are in that one only. On leaving, await `stop` and then release the claim.
- `claimGame` keeps a game to one tab.
- Games of the old engine move over (`engineAdapter/carryOverSaves.ts`). `moveOldGames` looks for them after the app starts, and `GameInner` moves the one it opens. The new record is written first, and the old save is deleted after that. `body.app.carriedFrom` names that save, and `carriedAt` says when it was last saved, so a move that was cut short isn't done twice. One tab moves games at a time (a Web Lock), and a save that changed meanwhile is moved again. `canCarryOver` tells which saves can move: those from before February 25, 2026 don't say who pitches. A league game that is already on the new engine only goes back to an older position when the player chose that save (`chosen` in its note). A second save of the same game gets `countsAs`, the id under which its result counts. Both only happen while the new engine is on.
- `storedDocs.ts` (`src/storage/`) reads and writes by what is on the disk instead of what this tab last saw. Don't use RxDB's incremental writes or `upsert` in new code (imports and `leagueStore` still use `upsert`): after one failed write that collection's later ones wait forever.
- RxDB keeps deleted documents on the disk with everything in them, and the app doesn't run its cleanup. That is why `removeStoredDoc` empties the big fields.

### CustomTeamStore API

```ts
CustomTeamStore.createCustomTeam(input: CreateCustomTeamInput, meta?: { id?: string }): Promise<string>
  // Throws if a team with the same name (case-insensitive) already exists.
  // A generated team may share its name with a team from another city.
CustomTeamStore.updateCustomTeam(id: string, updates: UpdateCustomTeamInput, ctx?: SanctionedWriteContext): Promise<void>
CustomTeamStore.deleteCustomTeam(id: string, options?: { cascade?: boolean }): Promise<void>
CustomTeamStore.listCustomTeams(filter?: { includeArchived?: boolean; withRoster?: boolean }): Promise<TeamWithRoster[]>
CustomTeamStore.exportPlayer(teamId: string, playerId: string): Promise<string>
  // Returns signed portable JSON bundle (type: "customPlayer", formatVersion: 1)
CustomTeamStore.importCustomTeams(json: string, options?: ImportCustomTeamsOptions): Promise<ImportCustomTeamsResult>
  // options.allowDuplicatePlayers = true → proceed despite duplicate players
```

`ImportCustomTeamsResult` carries `{ teams, created, remapped, skipped, duplicateWarnings, duplicatePlayerWarnings, requiresDuplicateConfirmation }`.

When `requiresDuplicateConfirmation` is `true`, the import was blocked because incoming players match existing player fingerprints. Surface `duplicatePlayerWarnings` to the user, then retry with `{ allowDuplicatePlayers: true }`.

### Player Fingerprints (`fingerprint` on `TeamPlayer`)

A player's optional `fingerprint` is stored in the DB. It is `fnv1a(JSON.stringify({name, role, batting, pitching}))`, without the `fielding` rating, computed by `buildPlayerSig()` and written by `sanitizePlayer()`, both in `packages/league/src/teams/`. It depends only on that content, so two players with the same name, role and stats match even when their IDs differ. Position, handedness, jersey number, look and pitching role don't count. An import compares fingerprints to warn about players who may already be on this device, and works one out for a stored player who has none.

### Player Looks (`look` on `PlayerRecord`)

How a player looks in 3D is drawn once and saved with the player: face, complexion, beard, height in centimetres, bulk, softness, socks, sleeves, shoes, batting gloves, and the colors of glove and bat. The rule is in `packages/league/src/teams/looks.ts`. Height and any previously saved weight can also affect ratings in new games; existing season rulesets and saved game setups retain their original behavior.

- `writePlayerRecords()` gives a look to everyone on a roster who has none, whatever way they joined. A look that comes with a player, as in an imported file, is kept. Nothing else replaces a saved one.
- A newcomer keeps their look even if a teammate has the same face.
- `fillLooks()` does the same at startup for players from before looks were saved. They keep the look that 3D drew for them until then. On teams with more players than there are faces, that depended on who pitched, so a few of them may change once. It leaves `updatedAt` alone, and a failure only means trying again at the next load.
- Exports carry it. An imported player without a look, or with one that can't be read, gets a new one.
- A season's `rosterSnapshot` leaves it out. 3D reads the players of the saved team in league games too, and `CustomTeamStore.listPlayerLooks()` finds those who are in a loaded game but have left the team.
- Face names are saved, so a face in `PLAYER_FACES` must never be renamed or used for another face. If one is removed, its players are given a new look.

### Team Fingerprints (`fingerprint` on `TeamRecord`)

A team's optional `fingerprint` is `fnv1a(id + name|abbreviation)`, with the name and abbreviation in lower case, computed by `buildTeamFingerprint()` in `packages/league/src/teams/fingerprints.ts`. An import skips a team whose fingerprint is already on this device. Roster changes don't affect it, so the same team is still recognized after trades. `updateCustomTeam` computes it again when the name or abbreviation changes. Because the ID is part of it, a copy of the team under another ID is not recognized as the same team.

### Export/Import Bundles

**Teams bundle** (`type: "customTeams"`, `formatVersion: 1`):

- Every player row carries an export-only `sig` (FNV-1a over `{name, role, batting, pitching}`, without the `fielding` rating) for tamper detection — stripped before DB storage.
- Bundle-level `sig` = `fnv1a(TEAMS_EXPORT_KEY + JSON.stringify(payload))`.

**Player bundle** (`type: "customPlayer"`, `formatVersion: 1`):

- Signed with `PLAYER_EXPORT_KEY`.
- Decoded by `parseExportedCustomPlayer(json)` — throws if tampered.

Import flow in `useImportCustomTeams` hook:

1. File upload or paste JSON triggers `importFn(json)`
2. If `result.requiresDuplicateConfirmation` → surface `duplicatePlayerWarnings`, await user choice
3. User confirms → `importFn(json, { allowDuplicatePlayers: true })`
4. User cancels → clear pending state

### Game Loop Integration

```
dispatch(action)
  ├─→ onDispatchRef.current(action)   ← pushes into actionBufferRef (Game/index.tsx)
  └─→ rawDispatch(action)             ← React state update → pitchKey++

useRxdbGameSync (runs when pitchKey changes, lives in GameInner.tsx)
  ├─→ drain actionBufferRef, keep only game events (GAME_EVENT_TYPES)
  └─→ SaveStore.appendEvents(saveId, events)

new save made / half-inning / gameOver / manual save / going to another page of the app (not a reload or closed tab)
  └─→ SaveStore.updateProgress(saveId, pitchKey, { stateSnapshot: { state, rngState } })
```

**Writes to saves take turns** (`inTurn` in `saveStore.ts`), and what plays or settles season games writes through `patchStored`, or `patchAllStored` for many documents at once (`seasonLock.ts`). Don't use RxDB's incremental writes (`incrementalPatch`, `incrementalRemove`): after one failed write, that collection's incremental queue never runs again.

**When the page may be going away** (`pagehide`, a hidden tab, or another screen of the app), `useRxdbGameSync` saves the exact position twice: in the save, and in `sessionStorage` under `gameLeft` (`leftGame.ts`), because a page that reloads may not live long enough for the database write. `GameInner` continues from `gameLeft` unless that game's save is further along or gone. Every write also stores the current `setup`, so changes to strategy and Manager Mode survive.

**Until the first save is written**, a started game is kept in `sessionStorage` under `gameBeingSaved` (`startedGame.ts`): its save id, `gameInstanceId`, setup and seed. A reload in that moment starts the same game again, with the same save and the same career stats id. `updateProgress` clears it with the first `stateSnapshot`; the end of the game, New Game and loading another save clear it too. A game that is left while its save is still being made is saved as it stood when it was left.
