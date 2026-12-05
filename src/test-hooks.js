// Hooks de soporte a pruebas (aislamiento y restablecimiento de datos).
//
// Solo se registran cuando TEST_MODE=true. En cualquier otro caso las rutas
// /__test/* no existen (404), de modo que no forman parte del comportamiento
// productivo de la aplicación. No modifican la lógica de negocio: únicamente
// restablecen o preparan el estado en memoria antes de cada prueba.

const isTestMode = () => process.env.TEST_MODE === "true";
const MAX_SEED = 10000;

function warn(service) {
  console.warn(`[${service}] TEST_MODE activo: endpoints /__test/* habilitados. No usar fuera de pruebas.`);
}

// Inventory: reset a los datos iniciales y seed de habitaciones para carga.
function registerInventoryTestHooks(app, rooms) {
  if (!isTestMode()) return;
  const initialRooms = rooms.map(room => ({ ...room }));

  // Restablece R101/R102 disponibles y R103 no disponible.
  app.post("/__test/reset", (_req, res) => {
    rooms.splice(0, rooms.length, ...initialRooms.map(room => ({ ...room })));
    res.json({ reset: true, rooms: rooms.length });
  });

  // Agrega N habitaciones disponibles (PERF-00001...) para pruebas de rendimiento.
  app.post("/__test/seed", (req, res) => {
    const count = req.body?.count;
    if (!Number.isInteger(count) || count < 1 || count > MAX_SEED) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: `count debe ser un entero entre 1 y ${MAX_SEED}` } });
    }
    const start = rooms.filter(room => room.id.startsWith("PERF-")).length;
    for (let i = start + 1; i <= start + count; i++) {
      rooms.push({
        id: `PERF-${String(i).padStart(5, "0")}`,
        name: `Habitación de carga ${i}`,
        type: "Doble",
        pricePerNight: 100,
        capacity: 2,
        available: true
      });
    }
    res.status(201).json({ seeded: count, rooms: rooms.length });
  });

  warn("inventory-api");
}

// Booking: vacía las reservas y reinicia el contador de IDs (B0001).
function registerBookingTestHooks(app, bookings, resetNextId) {
  if (!isTestMode()) return;

  app.post("/__test/reset", (_req, res) => {
    bookings.length = 0;
    resetNextId();
    res.json({ reset: true, bookings: 0 });
  });

  warn("booking-api");
}

module.exports = { registerInventoryTestHooks, registerBookingTestHooks };
