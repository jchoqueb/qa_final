// Resumen de resultados: escribe un JSON completo y un resumen legible
// (performance/results/<escenario>-summary.{json,txt}) y lo muestra en consola.

const ROWS = [
  ["http_req_duration{flow:query}", "Consultas (GET) vía gateway"],
  ["http_req_duration{flow:booking}", "Creación de reserva (POST) vía gateway"],
  ["booking_flow_duration", "Flujo de reserva completo (GET + POST)"],
  ["http_req_duration{flow:hop_compare,hop:gateway}", "Detalle de habitación vía gateway"],
  ["http_req_duration{flow:hop_compare,hop:direct}", "Detalle de habitación directo a Inventory"]
];

const ms = (v) => (v === undefined ? "-" : `${v.toFixed(1)} ms`);
const pct = (v) => (v === undefined ? "-" : `${(v * 100).toFixed(2)} %`);
const pad = (s, n) => String(s).padEnd(n);

function thresholdLines(metrics) {
  const lines = [];
  for (const [name, metric] of Object.entries(metrics)) {
    if (!metric.thresholds) continue;
    for (const [expr, result] of Object.entries(metric.thresholds)) {
      if (expr === "max>=0") continue; // submétricas informativas
      lines.push(`  ${result.ok ? "PASA " : "FALLA"}  ${name}: ${expr}`);
    }
  }
  return lines;
}

export function buildSummary(scenarioName, data) {
  const m = data.metrics;
  const value = (name, key) => m[name]?.values?.[key];
  const durationS = data.state.testRunDurationMs / 1000;

  const lines = [
    `Reserva360 · k6 · escenario: ${scenarioName.toUpperCase()}`,
    `Duración: ${durationS.toFixed(0)} s · VUs máx: ${value("vus_max", "max") ?? value("vus_max", "value")}`,
    "",
    "Volumen y errores",
    `  http_reqs ............ ${value("http_reqs", "count")} (${value("http_reqs", "rate")?.toFixed(2)} req/s)`,
    `  iterations ........... ${value("iterations", "count")}`,
    `  http_req_failed ...... ${pct(value("http_req_failed", "rate"))}`,
    `  checks ............... ${pct(value("checks", "rate"))}`,
    `  reservas confirmadas . ${value("bookings_confirmed", "count") ?? 0}`,
    `  conflictos 409 ....... ${value("business_conflicts", "count") ?? 0}`,
    `  errores 5xx/red ...... ${value("server_errors", "count") ?? 0}`,
    `  dataset agotado ...... ${value("rooms_exhausted", "count") ?? 0}`,
    `  datos recibidos ...... ${((value("data_received", "count") || 0) / 1024 / 1024).toFixed(1)} MB`,
    "",
    `Tiempos de respuesta     ${pad("avg", 11)}${pad("p(90)", 11)}${pad("p(95)", 11)}${pad("p(99)", 11)}max`
  ];
  for (const [name, label] of ROWS) {
    if (!m[name]) continue;
    const v = m[name].values;
    lines.push(`  ${pad(label, 42)}`);
    lines.push(`  ${pad("", 22)}${pad(ms(v.avg), 11)}${pad(ms(v["p(90)"]), 11)}${pad(ms(v["p(95)"]), 11)}${pad(ms(v["p(99)"]), 11)}${ms(v.max)}`);
  }
  lines.push("", "Thresholds (Quality Gate)", ...thresholdLines(m), "");
  return lines.join("\n");
}

export function makeHandleSummary(scenarioName) {
  return (data) => {
    const text = buildSummary(scenarioName, data);
    return {
      stdout: `\n${text}\n`,
      [`performance/results/${scenarioName}-summary.txt`]: text,
      [`performance/results/${scenarioName}-summary.json`]: JSON.stringify(data, null, 2)
    };
  };
}
