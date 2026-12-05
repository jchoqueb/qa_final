// Gestión de procesos de los servicios de Reserva360 para las pruebas.
// Cada servicio se ejecuta como proceso real (node src/<servicio>.js) en un
// puerto libre asignado por el sistema operativo, con TEST_MODE habilitado.
const { spawn } = require("child_process");
const net = require("net");
const path = require("path");

const SRC_DIR = path.join(__dirname, "..", "..", "src");

// Solicita al sistema operativo un puerto TCP libre.
function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// Variable de entorno que cada servicio usa para su puerto.
const PORT_ENV = { inventory: "INVENTORY_PORT", booking: "BOOKING_PORT", gateway: "PORT" };
const HEALTH_PATH = { inventory: "/health", booking: "/health", gateway: "/api/health" };

async function waitForHealth(url, child, output, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`El proceso terminó antes de estar listo (código ${child.exitCode}).\n${output.join("")}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch (_error) {
      // Aún no acepta conexiones: reintentar.
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Timeout esperando ${url}.\n${output.join("")}`);
}

/**
 * Inicia un servicio y espera a que su health check responda.
 * @param {"inventory"|"booking"|"gateway"} name
 * @param {object} [options]
 * @param {number} [options.port] puerto a usar (por defecto, uno libre)
 * @param {object} [options.env] variables adicionales (p. ej. INVENTORY_URL)
 * @returns {Promise<{name, port, url, stop: () => Promise<void>}>}
 */
async function startService(name, { port, env = {} } = {}) {
  const servicePort = port || await getFreePort();
  const output = [];
  const child = spawn(process.execPath, [path.join(SRC_DIR, `${name}.js`)], {
    env: { ...process.env, TEST_MODE: "true", ...env, [PORT_ENV[name]]: String(servicePort) },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stdout.on("data", chunk => output.push(chunk.toString()));
  child.stderr.on("data", chunk => output.push(chunk.toString()));

  const url = `http://127.0.0.1:${servicePort}`;
  try {
    await waitForHealth(url + HEALTH_PATH[name], child, output);
  } catch (error) {
    child.kill();
    throw error;
  }

  return {
    name,
    port: servicePort,
    url,
    output,
    stop: () => new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
      child.kill();
    })
  };
}

// Restablece el estado en memoria mediante los hooks de TEST_MODE.
async function resetState(...services) {
  for (const service of services) {
    const response = await fetch(`${service.url}/__test/reset`, { method: "POST" });
    if (!response.ok) throw new Error(`Reset falló en ${service.name}: HTTP ${response.status}`);
  }
}

module.exports = { getFreePort, startService, resetState };
