import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Whole games take a while, above all with coverage counted.
    testTimeout: 600_000,
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/contract/**", "./vitest.setup.ts", "src/index.ts"],
      thresholds: { lines: 94, functions: 94, branches: 85, statements: 94 },
    },
  },
});
