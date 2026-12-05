// Pruebas de contrato – lado PROVEEDOR (Inventory API).
//
// Reproduce contra Inventory API real cada interacción del contrato generado
// por el consumidor (pacts/BookingAPI-InventoryAPI.json) y comprueba que la
// respuesta cumple método, ruta, código HTTP, cabeceras, estructura y tipos.
// Antes de cada interacción se prepara su "provider state" con el hook
// POST /__test/reset (datos iniciales: R101 disponible, R103 no disponible,
// R999 inexistente).
const fs = require("fs");
const path = require("path");
const { Verifier } = require("@pact-foundation/pact");
const { startService, resetState } = require("../../support/services");

const PACT_FILE = path.resolve(__dirname, "..", "..", "..", "pacts", "BookingAPI-InventoryAPI.json");

let inventory;

beforeAll(async () => {
  inventory = await startService("inventory");
});

afterAll(async () => {
  await inventory?.stop();
});

test("Inventory API cumple el contrato publicado por Booking API (CT-01…CT-06)", async () => {
  if (!fs.existsSync(PACT_FILE)) {
    throw new Error(`No existe el contrato ${PACT_FILE}. Ejecute antes: npm run test:contract:consumer`);
  }

  const resetToInitialData = () => resetState(inventory);

  await new Verifier({
    provider: "InventoryAPI",
    providerBaseUrl: inventory.url,
    pactUrls: [PACT_FILE],
    stateHandlers: {
      "la habitación R101 existe y está disponible": resetToInitialData,
      "la habitación R103 existe y no está disponible": resetToInitialData,
      "la habitación R999 no existe": resetToInitialData
    },
    logLevel: "warn"
  }).verifyProvider();
}, 60000);
