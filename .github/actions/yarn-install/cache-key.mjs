import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

// Validation settings don't change the installed tree. Excluding these lets
// lint share the host cache while still independently validating every run.
const validationOnly = new Set([
  "YARN_ENABLE_HARDENED_MODE",
  "YARN_ENABLE_IMMUTABLE_INSTALLS",
  "YARN_ENABLE_IMMUTABLE_CACHE",
]);

export function dependencyFingerprint(cwd = process.cwd()) {
  // Unlike hashFiles('**/package.json'), this does not include the thousands of
  // manifests inside a restored node_modules tree. Names are hashed too, so
  // workspace additions/deletions invalidate even when their contents match.
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean)
    .filter((file) => !file.split("/").includes("node_modules"))
    .filter(
      (file) =>
        /(^|\/)(package\.json|yarn\.lock|\.yarnrc(\.yml)?|\.npmrc|\.nvmrc|\.node-version)$/.test(
          file,
        ) ||
        /(^|\/)yarn\.config\.cjs$/.test(file) ||
        /^\.yarn\/(patches|plugins|releases)\//.test(file) ||
        file === ".yarn/constraints.pro" ||
        /^\.github\/actions\/yarn-install\//.test(file),
    );
  const hash = createHash("sha256");
  for (const file of [...new Set(files)].sort()) {
    hash.update(file).update("\0");
    const path = join(cwd, file);
    hash.update(existsSync(path) ? readFileSync(path) : "<deleted>").update("\0");
  }
  if (!files.includes("package.json") || !files.includes("yarn.lock")) {
    throw new Error("Expected root package.json and yarn.lock");
  }
  return hash.digest("hex");
}

export function runtimeEnvironment(env) {
  return Object.fromEntries(
    Object.entries(env)
      .filter(
        ([name]) =>
          !validationOnly.has(name) &&
          (/^(YARN_|npm_config_)/i.test(name) ||
            /^(NODE_ENV|NODE_OPTIONS|CC|CXX|CFLAGS|CXXFLAGS|CPPFLAGS|LDFLAGS|LD_LIBRARY_PATH)$/.test(
              name,
            )),
      )
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

export function cacheKey({
  dependencies,
  runtime,
  immutable,
  node,
  yarn,
  osRelease,
  image,
  env,
  config,
}) {
  if (!dependencies) throw new Error("Dependency fingerprint is empty");
  const hash = createHash("sha256")
    .update(JSON.stringify({ runtime, immutable, node, yarn, osRelease, image, env, config }))
    .digest("hex");
  return `yarn-node-modules-v1-${hash}-${dependencies}`;
}

export function cachePaths(locations, installStatePath) {
  const paths = locations.map((location) =>
    location === "." ? "node_modules" : `${location}/node_modules`,
  );
  paths.push(installStatePath);
  for (const path of paths) {
    if (isAbsolute(path) || path.split(/[\\/]/).includes("..") || /[\r\n]/.test(path)) {
      throw new Error("Cache paths must stay inside the checkout");
    }
  }
  // Never glob **/node_modules: tar would archive nested trees twice, once as
  // part of the root tree and again for each nested match.
  return [...new Set(paths)]
    .filter(
      (path, _, all) => !all.some((parent) => parent !== path && path.startsWith(`${parent}/`)),
    )
    .join("\n");
}

function main() {
  const env = process.env;
  const runtime = env.CACHE_RUNTIME;
  if (!runtime || !["true", "false"].includes(env.CACHE_IMMUTABLE)) {
    throw new Error("Expected a runtime and a true/false immutable install mode");
  }
  let osRelease = "";
  if (process.platform === "linux") osRelease = readFileSync("/etc/os-release", "utf8");
  else if (process.platform === "darwin")
    osRelease = execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8" }).trim();

  // Read effective install settings as well as hashing repository config. This
  // covers runner/global Yarn configuration without logging configuration values.
  const installSettings = new Set([
    "nodeLinker",
    "nmMode",
    "nmHoistingLimits",
    "nmSelfReferences",
    "enableScripts",
    "supportedArchitectures",
    "enableGlobalCache",
    "installStatePath",
  ]);
  const yarnCommand = process.platform === "win32" ? "yarn.cmd" : "yarn";
  const options = { encoding: "utf8", shell: process.platform === "win32" };
  const config = execFileSync(yarnCommand, ["config", "--json"], options)
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter(({ key }) => installSettings.has(key))
    .map(({ key, effective }) => [
      key,
      key === "installStatePath"
        ? relative(process.cwd(), effective).replaceAll("\\", "/")
        : effective,
    ])
    .sort(([a], [b]) => a.localeCompare(b));
  if (config.find(([name]) => name === "nodeLinker")?.[1] !== "node-modules") {
    throw new Error("This cache helper requires Yarn's node-modules linker");
  }
  const locations = execFileSync(yarnCommand, ["workspaces", "list", "--json"], options)
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line).location);
  const paths = cachePaths(locations, config.find(([name]) => name === "installStatePath")[1]);
  const header = process.report.getReport().header;
  const key = cacheKey({
    dependencies: dependencyFingerprint(),
    runtime,
    immutable: env.CACHE_IMMUTABLE,
    node: {
      version: process.version,
      abi: process.versions.modules,
      platform: process.platform,
      arch: process.arch,
      glibc: header.glibcVersionRuntime ?? "",
    },
    yarn: execFileSync(yarnCommand, ["--version"], options).trim(),
    osRelease,
    // The host image changes underneath "-latest". The host runner's image is
    // irrelevant inside a container, whose explicit image is already in runtime.
    image: runtime === "host" ? [env.ImageOS ?? "", env.ImageVersion ?? ""] : [],
    env: runtimeEnvironment(env),
    config,
  });
  appendFileSync(
    env.GITHUB_OUTPUT,
    `key=${key}\npaths<<YARN_CACHE_PATHS\n${paths}\nYARN_CACHE_PATHS\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
