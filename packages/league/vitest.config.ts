import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Some tests make hundreds of schedules, which takes GitHub's machines longer than five seconds.
    testTimeout: 60_000,
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/types.ts", "src/**/index.ts", "src/testing/**"],
      thresholds: { lines: 94, functions: 94, branches: 85, statements: 94 },
    },
  },
});
