# Reserva360 – Estrategia integral de aseguramiento de calidad

[![Reserva360 CI](https://github.com/jchoqueb/qa_final/actions/workflows/ci.yml/badge.svg)](https://github.com/jchoqueb/qa_final/actions/workflows/ci.yml)
[![Reserva360 Performance](https://github.com/jchoqueb/qa_final/actions/workflows/performance.yml/badge.svg)](https://github.com/jchoqueb/qa_final/actions/workflows/performance.yml)

Proyecto final del módulo **QA Automation y Estrategias de Testing Modernas**. Sobre la aplicación Reserva360 (tres servicios Node.js) se diseñó y automatizó una estrategia de calidad guiada por riesgos, con pruebas **unitarias (selectivas), de integración, contrato, UI y rendimiento**, integradas en un pipeline CI/CD con **Quality Gates** que bloquean la entrega y un **despliegue continuo** que se verifica automáticamente.

**Autor:** Juan Choque Baldiviezo

**Demo en línea:** [qa-final.onrender.com](https://qa-final.onrender.com/). Se despliega automáticamente desde `main` solo cuando el Quality Gate aprueba (plan gratuito: la primera carga puede tardar ≈ 1 min en despertar).

---

## Resultados en una mirada

| Nivel | Herramienta | Pruebas | Resultado |
|---|---|---|---|
| Unitario (solo riesgos Críticos y Altos) | Jest | 10 (7 escenarios) | ✅ 10/10 en < 1 s |
| Integración Booking ↔ Inventory | Jest | 40 (10 escenarios) | ✅ 40/40 |
| Contrato consumidor/proveedor | Pact | 6 contratos + verificación del proveedor | ✅ 6/6 · ✅ proveedor |
| UI end-to-end | Playwright | 12 (7 escenarios) | ✅ 12/12 |
| Rendimiento | k6 | Smoke, Load, Stress, Spike + Breakpoint | ✅ todos los thresholds · 0 % errores en > 130 000 solicitudes |
| Pipeline CI/CD | GitHub Actions | 6 Quality Gates + deploy | ✅ bloqueo verificado ante fallos funcionales, de contrato y de rendimiento · rama protegida · deploy verificado en Render |

**5 defectos reales encontrados**, entre ellos un **XSS almacenado (crítico)** y la **falta de timeout entre servicios**. Detalle en [docs/defectos.md](docs/defectos.md).

**Cuello de botella identificado:** el gateway (saturación de CPU desde ≈ 200–250 req/s; multiplica por ≈ 5 la latencia de una consulta). Detalle en [docs/informe-k6.md](docs/informe-k6.md).

**Recomendación:** no liberar a producción hasta corregir DEF-05, DEF-02 y DEF-03; escalar el gateway y paginar el listado de habitaciones.

---

## Documentación

| Documento | Contenido |
|---|---|
| [Test Strategy](docs/test-strategy.md) | Alcance, análisis de riesgos (FMEA), enfoque por nivel, herramientas, datos, criterios, Quality Gates, trazabilidad, resultados y conclusiones |
| [Informe de rendimiento](docs/informe-k6.md) | Diseño de la carga, resultados, thresholds, cuellos de botella y recomendaciones |
| [Registro de defectos](docs/defectos.md) | DEF-01 a DEF-05 con pasos, resultado esperado/obtenido, causa e impacto |
| [Guion de la presentación](docs/presentacion.md) | Agenda con tiempos, diapositivas sugeridas, guion por bloque, cifras clave y preguntas frecuentes |
| [Evidencias](#evidencias) | Capturas del pipeline: ejecuciones aprobadas y bloqueadas, protección de rama y despliegue |

---

## Arquitectura

```mermaid
flowchart LR
    U[Navegador] -->|:3000| G[Gateway + Frontend]
    G -->|/api/inventory/*| I[Inventory API :4001]
    G -->|/api/bookings/*| B[Booking API :4002]
    B -->|consulta y bloquea habitación| I
```

| Componente | Responsabilidad | Puerto |
|---|---|---|
| Frontend + Gateway (`src/gateway.js`, `public/`) | Interfaz web y enrutamiento | 3000 |
| Inventory API (`src/inventory.js`) | Habitaciones, disponibilidad y bloqueo | 4001 |
| Booking API (`src/booking.js`) | Validación y registro de reservas; consume Inventory | 4002 |

Datos iniciales en memoria: **R101** y **R102** disponibles, **R103** no disponible. Se restablecen al reiniciar.

---

## Requisitos

- **Node.js 20 o superior** (CI usa Node.js 22)
- **npm**
- **k6** solo para las pruebas de rendimiento ([instalación](https://grafana.com/docs/k6/latest/set-up/install-k6/); en Windows: `winget install k6 --source winget`)

## Instalación

```bash
git clone https://github.com/jchoqueb/qa_final.git
cd qa_final
npm ci                                  # instalación reproducible desde package-lock.json
npx playwright install chromium         # navegador para las pruebas UI
```

## Ejecutar la aplicación

```bash
npm start          # modo normal → http://localhost:3000
npm run start:test # modo pruebas: habilita los hooks /__test/* (reset y seed de datos)
```

Para usar otro puerto en el gateway: `PORT=3100 npm start` (PowerShell: `$env:PORT="3100"; npm start`).

---

## Ejecutar las pruebas

Las suites de integración, contrato y UI **levantan los servicios automáticamente** en puertos dedicados; no es necesario iniciar la aplicación antes.

| Comando | Qué ejecuta | Duración aprox. |
|---|---|---|
| `npm run validate` | Análisis estático (ESLint) | 5 s |
| `npm run test:unit` | 10 pruebas unitarias del cliente Booking → Inventory | 1 s |
| `npm run test:integration` | 40 pruebas de integración | 10 s |
| `npm run test:contract` | Pact: genera el contrato (consumidor) y lo verifica (proveedor) | 10 s |
| `npm run test:ui` | 12 pruebas UI con Playwright | 25 s |
| `npm test` | Unitario + integración + contrato + UI | 50 s |

**Reportes generados:**
- JUnit de cada suite: `artifacts/junit/*.xml`
- Contrato Pact: `pacts/BookingAPI-InventoryAPI.json`
- Reporte visual de Playwright: `npx playwright show-report`

### Pruebas de rendimiento (k6)

Requieren la aplicación en **modo pruebas** en otra terminal:

```bash
# Terminal 1
npm run start:test

# Terminal 2
npm run perf:smoke        # 1 VU · 1 min
npm run perf:load         # hasta 20 VUs · 6 min
npm run perf:stress       # 10 → 60 VUs · 9 min
npm run perf:spike        # pico a 40 VUs · 3,5 min
npm run perf:breakpoint   # tasa creciente hasta ≈ 600 req/s · 6 min
```

Si el gateway no está en el puerto 3000: `k6 run -e BASE_URL=http://127.0.0.1:3100 performance/scenarios/smoke.js`.

Cada escenario genera en `performance/results/` un resumen (`*-summary.txt`), los datos completos (`*-summary.json`) y un **dashboard con gráficas** (`*-report.html`, abrir en el navegador). Los resultados de la ejecución de referencia están versionados en esa carpeta.

---

## Pipeline CI/CD

Definido en [.github/workflows/ci.yml](.github/workflows/ci.yml). Se ejecuta en cada **pull request hacia `main`** y en cada **push a `main`**.

```mermaid
flowchart LR
    V[QG-1 Validación + unitarias] --> IT[QG-2 Integración]
    V --> CC[QG-3 Contrato consumidor]
    CC -->|pact| CP[QG-3 Contrato proveedor]
    IT --> UI[QG-4 UI]
    CP --> UI
    UI --> PS[QG-5 Smoke k6]
    PS --> QG{Quality Gate}
    QG -->|solo push a main| D[Deploy a Render + smoke]
```

| Gate | Condición |
|---|---|
| QG-1 | `npm ci` y ESLint sin errores; 100 % de las pruebas unitarias |
| QG-2 | 100 % de las pruebas de integración |
| QG-3 | Contrato generado y verificado contra el proveedor real |
| QG-4 | 100 % de las pruebas UI |
| QG-5 | Smoke k6: `http_req_failed < 1 %`, `checks > 99 %`, p95 consultas < 800 ms, p95 reserva < 1500 ms |

- El job **Quality Gate** consolida los resultados, publica una tabla en el resumen de la ejecución y es el **check obligatorio** de la rama `main`.
- Cada job publica sus reportes como **artifacts** (JUnit, pact, reporte Playwright con trazas, resultados k6, log de la aplicación).
- **Deploy continuo:** en cada push a `main` que aprueba el Quality Gate, el pipeline ordena el despliegue a Render mediante un *deploy hook* (secreto `RENDER_DEPLOY_HOOK`; Auto-Deploy de Render desactivado). Luego, [scripts/post-deploy-smoke.js](scripts/post-deploy-smoke.js) espera a que la URL pública ejecute **el mismo commit** (`/api/version`) y verifica la interfaz, el gateway, Inventory, Booking y que los hooks `/__test/*` **no** existan en el ambiente.
- [.github/workflows/performance.yml](.github/workflows/performance.yml): **Load** en cada push a `main` y todas las noches; **Stress, Spike y Breakpoint** bajo demanda (*Actions → Reserva360 Performance → Run workflow*).

---

## Evidencias

Todas las capturas están en [docs/evidencias/](docs/evidencias/) y las ejecuciones completas, en la pestaña [Actions](https://github.com/jchoqueb/qa_final/actions).

| Qué se demuestra | Ejecución | Captura |
|---|---|---|
| Pipeline completo aprobado, con unitarias y deploy verificado | Push a `main` | 10, 11 |
| Bloqueo por fallo funcional | [PR #1](https://github.com/jchoqueb/qa_final/pull/1) · Booking acepta 31 noches → QG-2 Integración | 04, 04b |
| Bloqueo por ruptura de contrato | [PR #3](https://github.com/jchoqueb/qa_final/pull/3) · Inventory renombra `available` → QG-3 Contrato | 05, 05b |
| Bloqueo por rendimiento (las suites funcionales pasan) | [PR #2](https://github.com/jchoqueb/qa_final/pull/2) · +2 s al registrar una reserva → QG-5 Smoke k6 | 06, 06b |
| Merge bloqueado por la protección de `main` | PR #2 | 07, 08a–08d |
| Deploy omitido en un pull request | PR #6 | 10a |
| Load en CI y ejecución nocturna programada | Workflow `Reserva360 Performance` | 01b, 09 |

Los PR #1, #2 y #3 son demostraciones con defectos intencionales y se cerraron sin integrar.

### Pipeline aprobado

Los 8 jobs en verde: QG-1 con las 10 pruebas unitarias, integración y contrato en paralelo, UI, smoke de k6, Quality Gate y deploy a Render.

![Pipeline en main con deploy a Render](docs/evidencias/10-deploy-render-grafo.png)

![Quality Gate con unitarias](docs/evidencias/11-quality-gate-con-unitarias.png)

### Bloqueos: tres razones distintas

**PR #1 – fallo funcional:** QG-2 Integración falla; UI, smoke y deploy se omiten.

![PR #1: falla la integración](docs/evidencias/04-pr1-falla-integracion-grafo.png)

![PR #1: tabla del Quality Gate](docs/evidencias/04b-pr1-quality-gate-resumen.png)

**PR #3 – ruptura de contrato:** falla la verificación del proveedor (QG-3) y también la integración, porque Booking deja de entender la respuesta de Inventory.

![PR #3: falla el contrato](docs/evidencias/05-pr3-rompe-contrato-grafo.png)

![PR #3: tabla del Quality Gate](docs/evidencias/05b-pr3-quality-gate-resumen.png)

**PR #2 – regresión de rendimiento:** validación, integración, contrato y UI pasan; **solo el smoke de k6 (QG-5) falla** y el Quality Gate bloquea el cambio. Las consultas siguen en p95 4,2 ms, pero la creación de reserva sube a p95 ≈ 2,04 s y se incumplen los dos thresholds del flujo de reserva.

![PR #2: falla el smoke de rendimiento](docs/evidencias/06-pr2-regresion-rendimiento-grafo.png)

![PR #2: thresholds incumplidos en el smoke](docs/evidencias/06b-pr2-smoke-falla.png)

### Protección de la rama `main`

PR obligatorio (sin push directo), check **`Quality Gate`** requerido y sin excepción para administradores. Todo cambio sigue el flujo *rama → PR → Quality Gate ✅ → merge*. En el PR #2, aunque 5 checks pasan, fallan QG-5 y Quality Gate, y el botón *Merge pull request* queda deshabilitado.

![PR #2: merge bloqueado](docs/evidencias/07-pr2-merge-bloqueado.png)

![Quality Gate como check requerido](docs/evidencias/08c-proteccion-rama-quality-gate-requerido.png)

<details>
<summary>Resto de la configuración de la regla (08a, 08b, 08d)</summary>

![Regla de protección de main](docs/evidencias/08a-proteccion-rama-lista.png)

![PR obligatorio antes del merge](docs/evidencias/08b-proteccion-rama-pr-requerido.png)

![Sin bypass para administradores](docs/evidencias/08d-proteccion-rama-sin-bypass.png)

</details>

### Despliegue continuo

En `main`, después del Quality Gate, el job *Deploy · demo (Render)* ordena el despliegue y verifica la URL pública: Render ejecuta exactamente el commit aprobado (`GET /api/version`). En un pull request el deploy se omite por diseño: nada sin integrar llega al ambiente.

![PR #6: deploy omitido en el pull request](docs/evidencias/10a-pr6-deploy-omitido-en-pr.png)

![Demo desplegada en Render](docs/evidencias/10c-demo-render.png)

### Rendimiento en CI

**Load en CI** (workflow `Reserva360 Performance`, push a `main`): 5/5 thresholds cumplidos, mismo volumen que en local (±2 %).

![Load en CI](docs/evidencias/09-ci-load-resumen.png)

El primer run de la lista (*Reserva360 Performance #4: Scheduled*) es la ejecución nocturna automática del escenario Load.

![Ejecuciones del pipeline](docs/evidencias/01b-actions-ejecuciones-con-programado.png)

---

## Estructura del repositorio

```
├── src/                         Aplicación (gateway, inventory, booking)
│   ├── inventory-client.js      Cliente Booking → Inventory (extraído para Pact)
│   └── test-hooks.js            Hooks /__test/* (solo con TEST_MODE=true)
├── public/                      Frontend
├── tests/
│   ├── support/                 Gestión de procesos, stub de Inventory, cliente HTTP
│   ├── unit/                    Jest: 10 pruebas (cliente HTTP, riesgos Críticos y Altos)
│   ├── integration/             Jest: 40 pruebas
│   ├── contract/consumer|provider  Pact
│   └── ui/                      Playwright: fixtures (Page Object) y escenarios
├── performance/
│   ├── lib/                     Configuración, flujos, thresholds, resumen
│   ├── scenarios/               smoke, load, stress, spike, breakpoint
│   └── results/                 Resultados de la ejecución de referencia
├── scripts/
│   ├── ci-summary.js            Evaluación del Quality Gate en CI
│   └── post-deploy-smoke.js     Verificación del ambiente desplegado
├── .github/workflows/           ci.yml, performance.yml
└── docs/                        Estrategia, informe k6, defectos, presentación, evidencias
```

---

## Decisiones técnicas destacadas

- **Hooks de datos con `TEST_MODE`** (`src/test-hooks.js`): reset y seed del estado en memoria para pruebas independientes y deterministas. En ejecución normal no existen (404).
- **Stub de Inventory** en integración para simular caídas, latencia y respuestas corruptas, y para verificar qué llamadas realiza Booking.
- **Defectos como pruebas ejecutables:** `test.failing` (Jest) y `test.fail` (Playwright) describen el comportamiento correcto; avisarán cuando el defecto se corrija.
- **Unitarias selectivas:** solo para la lógica aislable de riesgos Críticos y Altos (el cliente HTTP de Booking: R-01, R-02, R-04), con `fetch` simulado. Señalan la causa exacta de DEF-02 y DEF-03 en menos de 1 s.
- **Validación de las propias pruebas:** mutaciones intencionales del código para confirmar que las suites detectan regresiones.
- **Medición por salto en k6:** la misma consulta vía gateway y directa a Inventory para aislar el costo del gateway.
- **Deploy verificado, no solo ordenado:** el pipeline confirma que la URL pública ejecuta el commit aprobado (`/api/version`) antes de ejecutar el smoke, y rechaza configuraciones inválidas del ambiente en lugar de reportarlas como éxito.

---

## Referencia de la API

### Inventory API (:4001)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/rooms` | Lista habitaciones |
| GET | `/rooms/:id` | Detalle; 404 si no existe |
| GET | `/rooms/:id/availability` | `{roomId, available, checkedAt}`; 404 si no existe |
| POST | `/rooms/:id/reserve` | Bloquea la habitación; 409 si no está disponible |

### Booking API (:4002)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/bookings` | Lista reservas |
| POST | `/bookings` | `{customerName, roomId, nights (1-30)}` → 201 `CONFIRMED`. Errores: 400 `VALIDATION_ERROR`, 404 `ROOM_NOT_FOUND`, 409 `ROOM_UNAVAILABLE`, 503 `INVENTORY_SERVICE_UNAVAILABLE` |

### Gateway (:3000)
`GET /api/health` · `GET /api/version` (commit desplegado) · `/api/inventory/rooms[/:id[/availability|/reserve]]` · `/api/bookings/bookings`

### Hooks de prueba (solo `TEST_MODE=true`)
`POST /__test/reset` (Inventory y Booking) · `POST /__test/seed {"count": N}` (Inventory)

---

> Aplicación académica con almacenamiento en memoria. No usar con datos reales ni ejecutar pruebas de carga contra servicios compartidos o productivos.
