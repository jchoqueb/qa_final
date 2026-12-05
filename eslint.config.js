// Análisis estático usado como paso "validate" del pipeline (Quality Gate QG-1).
const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  {
    ignores: ["node_modules/", "playwright-report/", "test-results/", "coverage/", "artifacts/", "pacts/", "performance/results/"]
  },
  js.configs.recommended,
  {
    // Servicios Node (CommonJS) y pruebas
    files: ["src/**/*.js", "tests/**/*.js", "*.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { ...globals.node, ...globals.jest }
    },
    rules: {
      // Variables con prefijo "_" se consideran intencionalmente no usadas
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }]
    }
  },
  {
    // Frontend (navegador)
    files: ["public/**/*.js"],
    languageOptions: { sourceType: "script", globals: globals.browser }
  },
  {
    // Scripts k6 (módulos ES con globales propios de k6)
    files: ["performance/**/*.js"],
    languageOptions: {
      sourceType: "module",
      globals: { __ENV: "readonly", __VU: "readonly", __ITER: "readonly", console: "readonly" }
    }
  }
];
