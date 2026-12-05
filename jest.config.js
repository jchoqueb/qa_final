// Jest ejecuta tres suites separadas (projects) para que el pipeline
// pueda correrlas en jobs independientes y reportarlas por separado.
const common = {
  testEnvironment: "node",
  testTimeout: 30000
};

// Nombre del reporte JUnit según la suite seleccionada (--selectProjects <nombre>).
const selectedIndex = process.argv.indexOf("--selectProjects");
const suiteName = selectedIndex > -1 ? process.argv[selectedIndex + 1] : "all";

module.exports = {
  projects: [
    { ...common, displayName: "integration", testMatch: ["<rootDir>/tests/integration/**/*.test.js"] },
    { ...common, displayName: "contract-consumer", testMatch: ["<rootDir>/tests/contract/consumer/**/*.test.js"] },
    { ...common, displayName: "contract-provider", testMatch: ["<rootDir>/tests/contract/provider/**/*.test.js"] }
  ],
  // Los servicios usan estado en memoria: un archivo de pruebas a la vez.
  maxWorkers: 1,
  reporters: [
    "default",
    ["jest-junit", {
      outputDirectory: "artifacts/junit",
      outputName: `${suiteName}-results.xml`,
      suiteName: `Reserva360 ${suiteName}`,
      classNameTemplate: "{classname}",
      titleTemplate: "{title}",
      addFileAttribute: "true"
    }]
  ]
};
