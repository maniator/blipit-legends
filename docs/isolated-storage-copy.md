# Isolated storage-copy experiment

`src/storage/isolatedRxCopy.ts` is an isolated test primitive, not an app startup path, migration, or cutover. It accepts an already-open RxDB source and a separate, empty Dexie destination; it never discovers, opens, or changes the player's database itself.

The caller **must stop all source writers, open a fresh source instance afterward to avoid stale cached documents, and keep writers stopped until the copy returns**. The required `sourceQuiesced: true` argument is an acknowledgment, not a lock or proof. The primitive cannot detect all concurrent changes or establish a consistent source snapshot. It must not be used in production until a separate, validated coordination and cutover design resolves that problem.

Old-tab fencing remains unresolved. In isolated fake-indexeddb and Dexie 4.4.2 probes, an older client reopened after a version upgrade; when the upgrade removed its `docs` store, the old client reported a schema difference, recreated that store and read an empty result. Neither a version bump nor removing a store is a fence.

The copy reads the 13 current collections as live logical documents. RxDB's internal metadata and tombstones are not copied; attachments cause an explicit failure. It checks collection names, IDs, destination emptiness, and destination contents. One destination transaction contains all writes, readback checks, and an isolated-test marker; a failed or interrupted transaction commits none of them. The marker is **not** a production migration-completion or authority marker. A nonempty destination is rejected rather than overwritten.

The primitive reads all source documents into memory and writes them in one transaction. Large databases may exceed available memory or storage. This experiment does not cover historical schema upgrades, raw recovery, full-disk behavior on real browsers, rollback after new writes, or competing old tabs. Those remain prerequisites for any production migration.
