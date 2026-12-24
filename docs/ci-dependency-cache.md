# CI dependency cache

`.github/actions/yarn-install` caches the installed workspace tree, not just Yarn's
download archives. It restores root and Yarn-listed workspace `node_modules`
directories and Yarn's install state (normally `.yarn/install-state.gz`).
Explicit workspace paths avoid archiving nested modules twice. Only an exact
key match skips installation. There are no
fallback keys, per-job/shard keys, browser caches, or duplicate download caches.
Successful misses save immediately before tests/builds, and only if dependency
inputs still match the checkout (important for Copilot's lockfile repairs).

## Job inventory

| Workflow                | Jobs using the cache                | Environment                                    |
| ----------------------- | ----------------------------------- | ---------------------------------------------- |
| CI                      | `unit` (all parts), `packages`      | Ubuntu host                                    |
| Lint                    | `lint`                              | Ubuntu host; always validates                  |
| Copilot Setup Steps     | `copilot-setup-steps`               | Ubuntu host; separate non-immutable key        |
| 3D Photo Booth          | `pictures`                          | Playwright container                           |
| 3D Browser Tests        | `broadcast`, `picture`              | Playwright container, macOS host respectively  |
| Playwright E2E          | `e2e` (all shards), `merge-reports` | Playwright container, Ubuntu host respectively |
| Update Visual Snapshots | `update-snapshots` (both browsers)  | Playwright container                           |
| Cut release             | `cut`                               | Ubuntu host                                    |

Jobs without dependencies need no cache: CI `build`, snapshot `trigger-e2e`,
PR Description Check `pr-description-check`, Release notes `note`, and Release
`release`. Existing job/step conditions, triggers, permissions, secrets, artifacts,
and browser installation remain unchanged. Copilot setup has no container.

## Compatibility and validation

Compatible jobs share keys across workflows/matrix entries. Keys include all
repository workspace manifests/lockfiles, Yarn/npm config, Node version files,
Yarn releases/plugins/patches/constraints, and the helper implementation. Git's
file inventory excludes ignored generated files; restored dependency manifests
do not pollute the fingerprint. Source-only changes do not invalidate it.

Runtime inputs include the actual Node version/ABI/platform/architecture/glibc,
actual Yarn version, OS release, host runner image version (for `*-latest` drift),
explicit container image, effective Yarn linker/build/architecture settings, and
install-related environment variables. When changing a container image, also
change the helper's `runtime` input; the focused test checks that they match.
Validation-only Yarn settings don't partition identical installs.

Lint deliberately runs `yarn install --immutable` with hardened mode enabled
even on a hit: skipping it would bypass lockfile/registry validation. A restored
install can avoid relinking, but validation may still fetch package archives.
Other CI installs are immutable on misses. Copilot retains `--no-immutable`;
repairs are not cached under the unrepaired checkout's key.

Run focused checks without installing dependencies:

```sh
node --test scripts/ci/yarn-cache.test.mjs
actionlint -shellcheck="" -pyflakes=""
```

## Capacity and limits

The repository already reports about 10.57 GB across 91 caches. This new namespace
does not delete those caches: an administrator should review obsolete caches.
New lockfiles, runner image updates, branches/PR cache scoping, and the necessary
host/container/macOS/Copilot partitions still create entries and may cause
eviction/cold installs. Concurrent misses can install in parallel before one wins
the shared cache save; avoiding that would require a separate dependency job.
No broad cache cleanup permissions or unsafe cross-environment sharing are added.

GitHub cache transport, Linux/macOS native binaries, and cold/warm timing require
live Actions runs to validate. Container tags should remain versioned and must
not be republished with incompatible libraries; move to a new tag if they change.
Copilot's infrastructure may clone a separate workspace after setup, so a restored
tree in this checkout is not a promise that its later clone also has dependencies.
