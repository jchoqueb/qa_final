const { spawn } = require("child_process");
const path = require("path");
const children = [];
// --test-mode habilita los hooks /__test/* (ver src/test-hooks.js) sin depender
// de la sintaxis de variables de entorno de cada shell (bash, PowerShell, cmd).
const testMode = process.argv.includes("--test-mode") || process.env.TEST_MODE === "true";
const gatewayPort = process.env.PORT || "3000";
const services = [
  ["inventory", { INVENTORY_PORT: "4001" }],
  ["booking", { BOOKING_PORT: "4002", INVENTORY_URL: "http://localhost:4001" }],
  ["gateway", { PORT: gatewayPort, INVENTORY_URL: "http://localhost:4001", BOOKING_URL: "http://localhost:4002" }]
];

for (const [file, env] of services) {
  const child = spawn(process.execPath, [path.join(__dirname, `${file}.js`)], {
    stdio: "inherit", env: { ...process.env, ...env, TEST_MODE: testMode ? "true" : "false" }
  });
  children.push(child);
}
function shutdown() {
  children.forEach(child => child.kill("SIGTERM"));
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
