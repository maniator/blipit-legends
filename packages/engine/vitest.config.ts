import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/contract/**", "src/index.ts"],
      thresholds: { lines: 94, functions: 94, branches: 85, statements: 94 },
    },
  },
});
