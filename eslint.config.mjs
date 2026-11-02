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
