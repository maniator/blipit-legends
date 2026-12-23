import globals from "globals";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import prettierRecommended from "eslint-plugin-prettier/recommended";

const noLongDashes = [
  "Literal[value=/[^—]—|—[^—]/]",
  "TemplateElement[value.raw=/—/]",
  "JSXText[value=/\\S\\s*—|—\\s*\\S/]",
].map((text) => ({
  selector: `${text}:not(CallExpression[callee.object.name=/^(appLog|log|console)$/] *, TaggedTemplateExpression *)`,
  message: "Players read this: use a period, comma or colon instead of a long dash.",
}));

export default tseslint.config(
  // Ignore generated and dependency directories
  { ignores: ["dist/**", "node_modules/**", ".vite/**"] },

  // TypeScript recommended rules
  ...tseslint.configs.recommended,

  // React flat-config recommended rules
  react.configs.flat.recommended,

  // Project-wide rules
  {
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "simple-import-sort": simpleImportSort,
    },
    settings: {
      react: { version: "detect" },
    },
    rules: {
      // React
      "react/react-in-jsx-scope": "off", // Not needed with React 17+ JSX transform
      "react/prop-types": "off", // TypeScript covers this

      // React Hooks
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",

      // Import / export ordering
      "simple-import-sort/imports": [
        "error",
        {
          groups: [
            // Side-effect imports (e.g. CSS)
            ["^\\u0000"],
            // React packages first
            ["^react$", "^react-dom(/.*)?", "^react/"],
            // Other external packages
            ["^@?\\w"],
            // Internal aliases
            ["^@(components|context|hooks|utils|constants|storage|test)(/|$)"],
            // Relative imports
            ["^\\."],
          ],
        },
      ],
      "simple-import-sort/exports": "error",

      // TypeScript
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],

      // General
      "no-console": "warn",

      // Deprecated shim guard: import sanctionedWrite from the canonical path only.
      // TODO(League Mode v2 cleanup): remove this rule once the shim file is deleted.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@feat/league/storage/sanctionedWrite",
              message:
                "Import from @storage/sanctionedWrite instead. The @feat/league/storage/sanctionedWrite shim is deprecated.",
            },
          ],
        },
      ],
    },
  },

  // Players read no long dashes: a period, comma or colon does it. A lone one marks an empty
  // cell, and the developers' log is not for players.
  {
    files: ["src/**/*.{ts,tsx}", "packages/**/*.{ts,tsx,mts}", "e2e/**/*.ts"],
    ignores: [
      "**/*.test.{ts,tsx}",
      "**/*.spec.ts",
      "**/*.manual.ts",
      "src/test/**",
      "src/sw.ts",
      "src/features/broadcast/booth/voice/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...noLongDashes,
      ],
    },
  },

  // Relax rules for test files
  {
    files: ["**/*.test.{ts,tsx}", "src/test/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "no-console": "off",
    },
  },

  // E2E Playwright tests — Node.js environment, no React rules
  {
    files: ["e2e/**/*.ts"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      "react-hooks/rules-of-hooks": "off",
      "react-hooks/exhaustive-deps": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "no-console": "off",
    },
  },

  // logger.ts intentionally uses console — it IS the logging abstraction
  {
    files: ["src/shared/utils/logger.ts"],
    rules: {
      "no-console": "off",
    },
  },

  // Service worker: add service-worker globals
  {
    files: ["src/sw.ts"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.serviceworker },
    },
  },

  // The engine package: rules and players only. It must give the same game on every
  // browser and with no screen, so it may not touch the app, the clock, the page, chance,
  // or the math functions whose last digit differs between browsers.
  {
    files: ["packages/engine/src/**/*.ts"],
    languageOptions: { globals: {} },
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.)|^(\\.\\./){2}",
              message: "The engine imports nothing from outside its own folder.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "navigator",
        "localStorage",
        "indexedDB",
        "fetch",
        "setTimeout",
        "setInterval",
        "requestAnimationFrame",
        "performance",
        "crypto",
        "Date",
      ],
      "no-restricted-properties": [
        "error",
        ...[
          ["random", "Use draw() from ../random, which is keyed by the seed."],
          ...["sin", "cos", "tan", "asin", "acos", "atan", "atan2"].map((name) => [name]),
          ...["exp", "expm1", "log", "log10", "log1p", "log2", "pow", "hypot", "cbrt"].map(
            (name) => [name],
          ),
          ...["sinh", "cosh", "tanh", "asinh", "acosh", "atanh"].map((name) => [name]),
        ].map(([property, message]) => ({
          object: "Math",
          property,
          message: message ?? "Browsers differ in the last digit. Use ../math.",
        })),
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "BinaryExpression[operator='**']",
          message: "Browsers may differ in the last digit of **. Multiply, or use ../math.",
        },
        ...noLongDashes,
      ],
      "no-console": "error",
    },
  },
  // Each part of the engine may use only the parts below it.
  ...Object.entries({
    contract: ["contract"],
    math: ["contract"],
    random: ["contract", "math"],
    people: ["contract", "math", "random"],
    physics: ["contract", "math", "random", "people"],
    brains: ["contract", "math", "people", "physics"],
    referee: ["contract", "math", "random", "people", "physics"],
    book: ["contract"],
    steps: ["contract", "math", "random", "people", "physics", "brains", "referee"],
  }).map(([part, below]) => ({
    files: [`packages/engine/src/${part}/**/*.ts`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: `^(?!\\./|\\.\\./(${below.join("|")})$)`,
              message: `In the engine, ${part} may import only: ${below.join(", ")}.`,
            },
          ],
        },
      ],
    },
  })),
  {
    files: ["packages/engine/**/*.test.ts", "packages/engine/vitest.config.ts"],
    rules: {
      "no-restricted-imports": "off",
      "no-restricted-properties": "off",
      "no-restricted-globals": "off",
      "no-restricted-syntax": "off",
    },
  },

  // The league package: teams, stats and seasons. It runs with no database, page or clock, and
  // IDs are handed in, so that the same season always gives the same answer.
  {
    files: ["packages/league/src/**/*.{ts,tsx,mts}"],
    languageOptions: { globals: {} },
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.)|^(\\.\\./){2}|^\\./.*\\.\\.",
              message: "The league package imports nothing from outside its own folder.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression, TSImportType",
          message: "Import at the top of the file, where the import rules can see it.",
        },
        ...noLongDashes,
      ],
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "navigator",
        "localStorage",
        "indexedDB",
        "fetch",
        "setTimeout",
        "setInterval",
        "requestAnimationFrame",
        "performance",
        "crypto",
        "globalThis",
        "Date",
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use seededRandom() from ../base." },
      ],
      "no-console": "error",
    },
  },
  // Seasons may use stats and teams, stats may use teams, and teams use neither.
  ...Object.entries({
    ".": ["base", "teams", "stats", "seasons"],
    base: [],
    teams: ["base"],
    stats: ["base", "teams"],
    seasons: ["base", "teams", "stats"],
  }).map(([part, below]) => ({
    files: [`packages/league/src/${part === "." ? "" : `${part}/**/`}*.{ts,tsx,mts}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: `^(?!\\./(?!.*\\.\\.)|\\.\\./(${below.join("|") || "-"})$)`,
              message: `In the league package, ${part} may import only: ${below.join(", ") || "nothing"}.`,
            },
          ],
        },
      ],
    },
  })),
  {
    files: ["packages/league/**/*.test.ts", "packages/league/vitest.config.ts"],
    rules: {
      "no-restricted-imports": "off",
      "no-restricted-properties": "off",
      "no-restricted-globals": "off",
      "no-restricted-syntax": "off",
    },
  },

  // The 3D package: players, ballpark, cameras and movements. It draws what it is told to, and
  // knows nothing of the app, the state of a game or its random numbers.
  {
    files: ["packages/scene3d/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.|three($|/)|@blipit/league$)|\\.\\./src/",
              message: "The 3D package imports only its own files, three and @blipit/league.",
            },
          ],
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Use cosmeticFor() from timeline/cosmetic.",
        },
      ],
    },
  },
  {
    files: ["packages/scene3d/src/**/*.{test,testHelper}.ts"],
    rules: { "no-restricted-imports": "off", "no-restricted-properties": "off" },
  },

  // Prettier (must be last – disables all conflicting formatting rules)
  prettierRecommended,
);
