// Smoke posterior al despliegue en el ambiente de demostración (Render).
// 1. Espera a que el ambiente ejecute el commit aprobado (GET /api/version).
//    El plan gratuito puede tardar en despertar y en construir: se reintenta.
// 2. Verifica los flujos de solo lectura y que los hooks de prueba no existan.
// No crea reservas: el ambiente queda limpio para la demostración.
//
// Uso: node scripts/post-deploy-smoke.js <url-base> <commit-esperado>
const fs = require("fs");

const baseUrl = (process.argv[2] || "").replace(/\/+$/, "");
const expectedCommit = process.argv[3] || "";
const WAIT_TIMEOUT_MS = Number(process.env.DEPLOY_WAIT_TIMEOUT_MS || 12 * 60 * 1000);
const POLL_INTERVAL_MS = 15 * 1000;

if (!baseUrl || !expectedCommit) {
  console.error("Uso: node scripts/post-deploy-smoke.js <url-base> <commit-esperado>");
  process.exit(2);
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function request(path, method = "GET") {
  const response = await fetch(`${baseUrl}${path}`, { method, signal: AbortSignal.timeout(60 * 1000) });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* respuesta HTML */ }
  return { status: response.status, text, body };
}

async function waitForCommit() {
  const start = Date.now();
  let lastSeen = "sin respuesta";
  while (Date.now() - start < WAIT_TIMEOUT_MS) {
    try {
      const { status, body } = await request("/api/version");
      lastSeen = status === 200 && body ? body.commit : `HTTP ${status}`;
      if (lastSeen === expectedCommit) {
        console.log(`Versión desplegada confirmada (${expectedCommit.slice(0, 7)}) en ${Math.round((Date.now() - start) / 1000)} s`);
        return;
      }
    } catch (error) {
      lastSeen = error.name;
    }
    console.log(`Esperando el commit ${expectedCommit.slice(0, 7)}… (actual: ${String(lastSeen).slice(0, 7)})`);
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`El ambiente no ejecuta el commit ${expectedCommit} después de ${Math.round(WAIT_TIMEOUT_MS / 1000)} s (último: ${lastSeen})`);
}

const CHECKS = [
  ["La interfaz web carga", async () => {
    const r = await request("/");
    return r.status === 200 && r.text.includes("Reserva360");
  }],
  ["El gateway está UP", async () => {
    const r = await request("/api/health");
    return r.status === 200 && r.body?.status === "UP";
  }],
  ["Inventory responde a través del gateway", async () => {
    const r = await request("/api/inventory/rooms");
    return r.status === 200 && Array.isArray(r.body?.data) && r.body.data.some(room => room.id === "R101");
  }],
  ["Booking responde a través del gateway", async () => {
    const r = await request("/api/bookings/bookings");
    return r.status === 200 && Array.isArray(r.body?.data);
  }],
  ["Los hooks de prueba están deshabilitados (TEST_MODE apagado)", async () => {
    const [inventory, booking] = await Promise.all([
      request("/api/inventory/__test/reset", "POST"),
      request("/api/bookings/__test/reset", "POST")
    ]);
    return inventory.status === 404 && booking.status === 404;
  }]
];

async function main() {
  await waitForCommit();

  const results = [];
  for (const [name, check] of CHECKS) {
    const ok = await check().catch(() => false);
    results.push({ name, ok });
    console.log(`${ok ? "✅" : "❌"} ${name}`);
  }

  const passed = results.every(r => r.ok);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = results.map(r => `| ${r.ok ? "✅" : "❌"} | ${r.name} |`).join("\n");
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      `### ${passed ? "🚀 Despliegue verificado" : "❌ Smoke posterior al despliegue fallido"}`,
      "",
      `Ambiente: ${baseUrl} · commit \`${expectedCommit.slice(0, 7)}\``,
      "",
      "| Resultado | Verificación |",
      "|---|---|",
      rows,
      ""
    ].join("\n"));
  }
  if (!passed) process.exit(1);
}

main().catch(error => {
  console.error(error.message);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ❌ Despliegue no verificado\n\n${error.message}\n`);
  }
  process.exit(1);
});
