import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import svelte from "eslint-plugin-svelte";
import tseslint from "typescript-eslint";

const timerMessage =
  "Do not poll with timers. Prefer MutationObserver, ResizeObserver, iframe load, onChartReady, or promises.";

const restrictedGlobals = [
  "error",
  { name: "setInterval", message: timerMessage },
  { name: "setTimeout", message: timerMessage },
];

const restrictedProperties = ["window", "globalThis", "self", "global"].flatMap((object) =>
  ["setInterval", "setTimeout"].map((property) => ({
    object,
    property,
    message: timerMessage,
  })),
);

export default tseslint.config(
  { ignores: ["dist/**", "bundle/**", "node_modules/**", ".chrome-profile/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...svelte.configs["flat/recommended"],
  {
    files: ["**/*.svelte"],
    languageOptions: {
      globals: {
        ...globals.browser,
        chrome: "readonly",
      },
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      "no-restricted-globals": restrictedGlobals,
    },
  },
  {
    rules: {
      "no-empty": ["error", { allowEmptyCatch: false }],
      "no-restricted-properties": ["error", ...restrictedProperties],
    },
  },
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      globals: {
        ...globals.browser,
        chrome: "readonly",
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "no-unused-private-class-members": "error",
      "@typescript-eslint/no-unused-private-class-members": "error",
      "no-restricted-globals": restrictedGlobals,
    },
  },
  {
    files: ["vite.config.ts", "vitest.config.ts", "svelte.config.js", "eslint.config.mjs"],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
