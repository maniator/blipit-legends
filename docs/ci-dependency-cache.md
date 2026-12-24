# CI dependency cache

The shared `.github/actions/yarn-install` action uses GitHub's official
`actions/setup-node` Yarn cache for downloaded packages and `actions/cache` to
cache installed `node_modules` and Yarn's install state. `setup-node` does not
cache `node_modules` itself. CI, lint, Copilot setup, photo booth, 3D and regular
Playwright tests, snapshot updates, and release preparation use it.

See GitHub's [`setup-node` Yarn caching documentation](https://github.com/actions/setup-node/blob/main/docs/advanced-usage.md#caching-packages-data)
and [`actions/cache` documentation](https://github.com/actions/cache).

Only exact cache hits skip installation. GitHub's `hashFiles` fingerprints the
lockfiles, manifests, Yarn configuration and release files while excluding
`node_modules`. The key also separates operating systems, architectures,
Node versions, runner images, container images and immutable install modes.
When changing a container image, update its `runtime` input too.

Lint still runs an immutable, hardened Yarn install to validate the lockfile and
registry, even on a hit. Copilot setup keeps its non-immutable install; if it
repairs dependency inputs, the action does not save that install under the
original cache key. Workflows without dependencies do not need a cache.

Run the focused checks with:

```sh
node --test scripts/ci/yarn-cache.test.mjs
actionlint -shellcheck="" -pyflakes=""
```

GitHub cache eviction and concurrent cold runs can still cause installations.
Copilot may clone a separate workspace after setup, so its later clone is not
guaranteed to contain the restored install.
