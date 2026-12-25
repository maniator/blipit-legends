# `@blipit/testing`

Shared test setup entry points for the app and workspace packages.

Use these setup modules from Vitest configs instead of duplicating setup files across packages.
The generic setup contains browser, IndexedDB, and RxDB primitives only. App-specific React theming
and game-test scheduling stay in the app's `src/test/setup.ts`.

## Exports

- `@blipit/testing/setup/react-global`
- `@blipit/testing/setup/crypto-subtle`
- `@blipit/testing/setup/setup`
- `@blipit/testing/paths` for resolving repository-owned test fixtures without cwd-dependent paths
