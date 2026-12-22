import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;
const takeScreenshots = !!process.env.PLAYWRIGHT_SCREENSHOTS;
const recordDatabase = !!process.env.RECORD_DATABASE;

// In CI most 3D Broadcast specs draw without a graphics card, which is slow. They have their own
// project and their own workflow (playwright-3d.yml), so the other tests don't wait for them.
const BROADCAST_3D = "**/broadcast{,-*}.spec.ts";

// Every spec that starts a game. A test in them that loads a save plays it on today's engine, so
// new-engine.spec.ts has twins of those that matter to Manager Mode.
const NEW_ENGINE_SPECS = [
  "audio",
  "batting-stats",
  "determinism",
  "game-analytics",
  "help-page",
  "home",
  "layout",
  "manage-teams-and-custom-game-flow",
  "manager-mode",
  "modals",
  "new-engine",
  "notifications",
  "qa-regression",
  "responsive-smoke",
  "smoke",
  "speed-and-pause",
  "starting-pitcher-selection",
  "stats",
  "stuck-game",
  "substitution",
  "touch-targets",
].map((name) => `**/${name}.spec.ts`);

// Tests in those specs that save a game first. They join once the new engine's games can be saved.
const NEEDS_SAVES = [
  /Load Saved Game → load a save → stays on game screen/,
  /custom team game: scoreboard, log, and saves list/,
  /import a team via file, start an exhibition game, save it/,
  /delete button removes a save from the list/,
  /'Update save' shown instead/,
  /'Save current game' IS shown after loading/,
  /a save made in the first moments of a game/,
  /a game reloaded before its first/,
  /expands save-slot action button/,
  // There is no game to come back to without a save.
  /even when an active game already exists/,
  /Resume Current Game (returns|is still there|button appears)/,
  /does not break Resume on return/,
  /won't affect the current game when navigating from an active game/,
];

export default defineConfig({
  testDir: "./e2e/tests",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 4 : undefined,
  timeout: 90_000,
  // In CI: each shard writes a blob report; the merge-reports job combines them
  // into a single HTML report (playwright-report-merged artifact, 14-day retention).
  // "line" reporter prints each test result immediately as it finishes, so
  // failures surface during the run rather than only at the end.  This lets
  // you start fixing the first failing test while remaining shards are still
  // running, instead of waiting for the full shard to complete.
  reporter: isCI
    ? [["github"], ["blob"], ["line"]]
    : [["line"], ["json", { outputFile: "playwright-report/report.json" }]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    // ── Determinism tests ──────────────────────────────────────────────────
    // Run only on desktop Chromium: these tests verify PRNG reproducibility,
    // not viewport behaviour.  Each test spawns two sequential fresh browser
    // contexts, so running on all 6 device projects would be very slow and
    // add no additional value.
    {
      name: "determinism",
      testMatch: "**/determinism.spec.ts",
      grepInvert: /@flaky/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },

    // ── Screenshots (on-demand only) ──────────────────────────────────────
    // Run manually to regenerate docs/screenshots/:
    //   PLAYWRIGHT_SCREENSHOTS=1 npx playwright test --project=screenshots
    // Excluded from normal local runs and CI unless the env var is set.
    ...(takeScreenshots
      ? [
          {
            name: "screenshots",
            testMatch: "**/take-screenshots.spec.ts",
            use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
          },
        ]
      : []),

    // ── Database recording (on-demand only) ───────────────────────────────
    // See e2e/tests/record-database.spec.ts for when and how to run it.
    ...(recordDatabase
      ? [
          {
            name: "record-database",
            testMatch: "**/record-database.spec.ts",
            use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
          },
        ]
      : []),

    // ── 3D Broadcast ───────────────────────────────────────────────────────
    // Chromium only: the specs set their own viewports to cover phones and tablets.
    {
      name: "broadcast",
      testMatch: BROADCAST_3D,
      grepInvert: /@flaky/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },

    // ── The new engine ─────────────────────────────────────────────────────
    // The same screens played by the new engine, which a hidden switch turns on.
    {
      name: "new-engine",
      testMatch: NEW_ENGINE_SPECS,
      // Its games can't be saved yet, and league games stay on today's engine until they can.
      grepInvert: [/@mobile-only|@iphone-15-only|@flaky|@league/, ...NEEDS_SAVES],
      // The pictures hold today's play-by-play, which is another game. The rest still counts.
      ignoreSnapshots: true,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        storageState: {
          cookies: [],
          origins: [
            {
              origin: "http://localhost:5173",
              localStorage: [{ name: "_newEngine", value: "1" }],
            },
          ],
        },
      },
    },

    // ── All other tests ────────────────────────────────────────────────────
    {
      name: "desktop",
      testIgnore: [
        BROADCAST_3D,
        "**/determinism.spec.ts",
        "**/new-engine.spec.ts",
        "**/metrics-baseline.spec.ts",
        "**/record-database.spec.ts",
        "**/take-screenshots.spec.ts",
      ],
      // Static project routing for formerly runtime-skipped tests.
      grepInvert: /@mobile-only|@iphone-15-only|@flaky/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "tablet",
      testIgnore: [
        BROADCAST_3D,
        "**/determinism.spec.ts",
        "**/new-engine.spec.ts",
        "**/batting-stats.spec.ts",
        "**/metrics-baseline.spec.ts",
        "**/record-database.spec.ts",
        "**/take-screenshots.spec.ts",
      ],
      // Tablet excludes desktop-, chromium-, iPhone-15-, and phone-only tests.
      grepInvert: /@desktop-only|@chromium-only|@iphone-15-only|@mobile-only|@flaky/,
      use: { ...devices["iPad (gen 7)"], viewport: { width: 820, height: 1180 } },
    },
    {
      name: "iphone-15-pro-max",
      testIgnore: [
        BROADCAST_3D,
        "**/determinism.spec.ts",
        "**/new-engine.spec.ts",
        "**/batting-stats.spec.ts",
        "**/metrics-baseline.spec.ts",
        "**/record-database.spec.ts",
        "**/take-screenshots.spec.ts",
      ],
      // Pro Max runs mobile tests, but not desktop/chromium/iPhone-15-specific ones.
      grepInvert: /@desktop-only|@chromium-only|@iphone-15-only|@flaky/,
      use: { ...devices["iPhone 15 Pro Max"] },
    },
    {
      name: "iphone-15",
      testIgnore: [
        BROADCAST_3D,
        "**/determinism.spec.ts",
        "**/new-engine.spec.ts",
        "**/batting-stats.spec.ts",
        "**/metrics-baseline.spec.ts",
        "**/record-database.spec.ts",
        "**/take-screenshots.spec.ts",
      ],
      // iPhone 15 is the only project that runs @iphone-15-only snapshots.
      grepInvert: /@desktop-only|@chromium-only|@flaky/,
      use: { ...devices["iPhone 15"] },
    },
    {
      name: "pixel-7",
      testIgnore: [
        BROADCAST_3D,
        "**/determinism.spec.ts",
        "**/new-engine.spec.ts",
        "**/batting-stats.spec.ts",
        "**/metrics-baseline.spec.ts",
        "**/record-database.spec.ts",
        "**/take-screenshots.spec.ts",
      ],
      // Pixel runs mobile and chromium tests, but excludes desktop/iPhone-15-specific ones.
      grepInvert: /@desktop-only|@iphone-15-only|@flaky/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "pixel-5",
      testIgnore: [
        BROADCAST_3D,
        "**/determinism.spec.ts",
        "**/new-engine.spec.ts",
        "**/batting-stats.spec.ts",
        "**/metrics-baseline.spec.ts",
        "**/record-database.spec.ts",
        "**/take-screenshots.spec.ts",
      ],
      // Pixel runs mobile and chromium tests, but excludes desktop/iPhone-15-specific ones.
      grepInvert: /@desktop-only|@iphone-15-only|@flaky/,
      use: { ...devices["Pixel 5"] },
    },
  ],
  // Serve the production build for stable, dev-mode-free E2E tests.
  // Run `yarn build` first locally if dist/ is stale.
  webServer: {
    command: "npx vite preview --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: !isCI,
    stdout: "ignore",
    stderr: "pipe",
    timeout: 120_000,
  },
});
