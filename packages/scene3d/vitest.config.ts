import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Some tests pose thousands of bodies, which takes GitHub's machines longer than five seconds.
    testTimeout: 60_000,
    environment: "happy-dom",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/*.testHelper.ts", "src/**/types.ts"],
      // The app's tests of whole games and the browser tests cover much of the drawing code.
      thresholds: { lines: 80, functions: 80, branches: 90, statements: 80 },
    },
  },
});
