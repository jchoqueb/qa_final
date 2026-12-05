// Jest ejecuta tres suites separadas (projects) para que el pipeline
// pueda correrlas en jobs independientes y reportarlas por separado.
const common = {
  testEnvironment: "node",
  testTimeout: 30000
};

module.exports = {
  projects: [
    { ...common, displayName: "integration", testMatch: ["<rootDir>/tests/integration/**/*.test.js"] },
    { ...common, displayName: "contract-consumer", testMatch: ["<rootDir>/tests/contract/consumer/**/*.test.js"] },
    { ...common, displayName: "contract-provider", testMatch: ["<rootDir>/tests/contract/provider/**/*.test.js"] }
  ],
  // Los servicios usan puertos fijos y estado en memoria: una suite a la vez.
  maxWorkers: 1,
  reporters: [
    "default",
    ["jest-junit", { outputDirectory: "artifacts/junit", outputName: "jest-results.xml", addFileAttribute: "true" }]
  ]
};
