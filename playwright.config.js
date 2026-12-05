// Configuración de las pruebas UI E2E (Playwright).
// Playwright levanta los tres servicios en puertos dedicados a pruebas, con
// TEST_MODE habilitado, para no interferir con una instancia de desarrollo
// (3000/4001/4002) que pueda estar en ejecución.
const { defineConfig, devices } = require("@playwright/test");

const PORTS = { gateway: 3100, inventory: 4101, booking: 4102 };
const INVENTORY_URL = `http://127.0.0.1:${PORTS.inventory}`;
const BOOKING_URL = `http://127.0.0.1:${PORTS.booking}`;
const BASE_URL = `http://127.0.0.1:${PORTS.gateway}`;

// Expuestas para las fixtures (reset de datos antes de cada prueba).
process.env.UI_INVENTORY_URL = INVENTORY_URL;
process.env.UI_BOOKING_URL = BOOKING_URL;

const service = (file, url, env) => ({
  command: `node src/${file}.js`,
  url,
  env: { TEST_MODE: "true", ...env },
  reuseExistingServer: false,
  timeout: 20000,
  stdout: "ignore",
  stderr: "pipe"
});

module.exports = defineConfig({
  testDir: "./tests/ui",
  // Estado en memoria compartido: las pruebas se ejecutan en serie.
  fullyParallel: false,
  workers: 1,
  // En CI un reintento permite identificar pruebas inestables (aparecen
  // como "flaky" en el reporte) sin ocultarlas; en local, ninguno.
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  timeout: 30000,
  expect: { timeout: 5000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["junit", { outputFile: "artifacts/junit/ui-results.xml" }]
  ],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    service("inventory", `${INVENTORY_URL}/health`, { INVENTORY_PORT: String(PORTS.inventory) }),
    service("booking", `${BOOKING_URL}/health`, { BOOKING_PORT: String(PORTS.booking), INVENTORY_URL }),
    service("gateway", `${BASE_URL}/api/health`, { PORT: String(PORTS.gateway), INVENTORY_URL, BOOKING_URL })
  ]
});
