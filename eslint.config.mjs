import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import svelte from "eslint-plugin-svelte";
import tseslint from "typescript-eslint";

const restrictedGlobals = [
  "error",
  {
    name: "setInterval",
    message:
      "Do not poll with setInterval. Prefer MutationObserver, ResizeObserver, iframe load, onChartReady, or promises.",
  },
  {
    name: "setTimeout",
    message:
      "Do not poll with setTimeout. Prefer MutationObserver, ResizeObserver, iframe load, onChartReady, or promises. A one-shot race guard needs a justified eslint-disable.",
  },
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
    rules: {
      "no-empty": ["error", { allowEmptyCatch: false }],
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
