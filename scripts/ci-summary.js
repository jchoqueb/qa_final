// Quality Gate final del pipeline.
// Reúne el resultado de cada job, los reportes JUnit de las suites y los
// thresholds del smoke de k6; publica una tabla en el resumen del workflow
// ($GITHUB_STEP_SUMMARY) y termina con código 1 si algún control falló.
//
// Uso: NEEDS_JSON='${{ toJSON(needs) }}' node scripts/ci-summary.js <dir-artifacts>
const fs = require("fs");
const path = require("path");

const artifactsDir = process.argv[2] || "ci-artifacts";
const needs = JSON.parse(process.env.NEEDS_JSON || "{}");

const GATES = [
  { job: "validate", gate: "QG-1", label: "Validación (npm ci + ESLint + pruebas unitarias)", junit: "unit-results.xml" },
  { job: "integration", gate: "QG-2", label: "Pruebas de integración", junit: "integration-results.xml" },
  { job: "contract-consumer", gate: "QG-3", label: "Contrato · consumidor (genera pact)", junit: "contract-consumer-results.xml" },
  { job: "contract-provider", gate: "QG-3", label: "Contrato · verificación del proveedor", junit: "contract-provider-results.xml" },
  { job: "ui", gate: "QG-4", label: "Pruebas UI (Playwright)", junit: "ui-results.xml" },
  { job: "perf-smoke", gate: "QG-5", label: "Smoke de rendimiento (k6)" }
];

const ICON = { success: "✅", failure: "❌", cancelled: "⚪", skipped: "⏭️" };

function findFile(dir, name) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFile(full, name);
      if (found) return found;
    } else if (entry.name === name) {
      return full;
    }
  }
  return null;
}

// Totales del elemento raíz <testsuites> (formato de jest-junit y Playwright).
function readJUnit(name) {
  const file = findFile(artifactsDir, name);
  if (!file) return null;
  const xml = fs.readFileSync(file, "utf8");
  const root = xml.match(/<testsuites\b[^>]*>/);
  if (!root) return null;
  const attr = (key) => Number((root[0].match(new RegExp(`\\b${key}="([\\d.]+)"`)) || [])[1] || 0);
  return {
    tests: attr("tests"),
    failures: attr("failures") + attr("errors"),
    skipped: attr("skipped"),
    time: attr("time")
  };
}

function readK6Smoke() {
  const file = findFile(artifactsDir, "smoke-summary.json");
  if (!file) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const lines = ["## Reserva360 · Quality Gate", ""];
lines.push("| Gate | Control | Resultado | Pruebas | Fallidas | Duración |");
lines.push("|---|---|---|---|---|---|");

let allPassed = true;
for (const { job, gate, label, junit } of GATES) {
  const result = needs[job]?.result || "no ejecutado";
  if (result !== "success") allPassed = false;
  const report = junit ? readJUnit(junit) : null;
  lines.push(`| ${gate} | ${label} | ${ICON[result] || "❔"} ${result} | ${report ? report.tests : "—"} | ${report ? report.failures : "—"} | ${report ? `${report.time.toFixed(1)} s` : "—"} |`);
}

const k6 = readK6Smoke();
if (k6) {
  const m = k6.metrics;
  const v = (name, key) => m[name]?.values?.[key];
  const fmt = (n) => (n === undefined ? "—" : `${n.toFixed(1)} ms`);
  lines.push("", "### Smoke de rendimiento (k6)", "");
  lines.push("| Métrica | Valor | Threshold | Estado |", "|---|---|---|---|");
  const rows = [
    ["http_req_failed", `${((v("http_req_failed", "rate") || 0) * 100).toFixed(2)} %`, "rate<0.01"],
    ["checks", `${((v("checks", "rate") || 0) * 100).toFixed(2)} %`, "rate>0.99"],
    ["http_req_duration{flow:query}", `p95 ${fmt(v("http_req_duration{flow:query}", "p(95)"))}`, "p(95)<800"],
    ["http_req_duration{flow:booking}", `p95 ${fmt(v("http_req_duration{flow:booking}", "p(95)"))}`, "p(95)<1500"],
    ["booking_flow_duration", `p95 ${fmt(v("booking_flow_duration", "p(95)"))}`, "p(95)<1500"]
  ];
  for (const [name, value, expr] of rows) {
    const ok = m[name]?.thresholds?.[expr]?.ok;
    lines.push(`| \`${name}\` | ${value} | \`${expr}\` | ${ok === undefined ? "—" : ok ? "✅" : "❌"} |`);
  }
  lines.push("", `Solicitudes: ${v("http_reqs", "count")} · Reservas confirmadas: ${v("bookings_confirmed", "count") || 0}`);
}

lines.push("", allPassed
  ? "### ✅ Quality Gate aprobado: el cambio puede integrarse."
  : "### ❌ Quality Gate rechazado: al menos un control obligatorio no se cumplió. El merge queda bloqueado.");

const output = lines.join("\n") + "\n";
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, output);
console.log(output);
process.exit(allPassed ? 0 : 1);
