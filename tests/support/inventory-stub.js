// Stub HTTP de Inventory API controlado por la prueba.
// Permite: (1) registrar qué llamadas recibe Booking -> Inventory y
// (2) simular respuestas que el Inventory real no produce (fallos, latencia,
// cuerpos no procesables, conflictos).
const express = require("express");
const { getFreePort } = require("./services");

const defaultHandlers = {
  availability: (req, res) => res.json({ roomId: req.params.id, available: true, checkedAt: new Date().toISOString() }),
  reserve: (req, res) => res.json({ roomId: req.params.id, reserved: true, status: "HELD" })
};

async function startInventoryStub() {
  const calls = [];
  let handlers = { ...defaultHandlers };

  const app = express();
  app.use((req, _res, next) => {
    calls.push({ method: req.method, path: req.path });
    next();
  });
  app.get("/rooms/:id/availability", (req, res) => handlers.availability(req, res));
  app.post("/rooms/:id/reserve", (req, res) => handlers.reserve(req, res));

  const port = await getFreePort();
  const server = await new Promise(resolve => {
    const s = app.listen(port, "127.0.0.1", () => resolve(s));
  });

  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    /** Reemplaza el comportamiento de "availability" y/o "reserve". */
    on(overrides) {
      handlers = { ...handlers, ...overrides };
    },
    /** Vuelve al comportamiento por defecto y limpia el registro de llamadas. */
    reset() {
      handlers = { ...defaultHandlers };
      calls.length = 0;
    },
    stop: () => new Promise(resolve => {
      server.closeAllConnections();
      server.close(() => resolve());
    })
  };
}

module.exports = { startInventoryStub };
