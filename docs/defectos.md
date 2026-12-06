# Registro de defectos – Reserva360

Defectos identificados durante la ejecución de la estrategia de pruebas (2026-12-05 y 2026-12-06). Cada defecto está asociado a un riesgo (ver [Test Strategy §4](test-strategy.md#4-análisis-de-riesgos)) y a una prueba automatizada que lo reproduce.

**Convención:** las pruebas que documentan un defecto abierto usan `test.failing` (Jest) o `test.fail` (Playwright). Describen el comportamiento **correcto**; Jest las reporta como aprobadas mientras el defecto exista y **fallarán cuando se corrija**, indicando que deben convertirse en pruebas normales. Así el defecto queda documentado de forma ejecutable sin bloquear el pipeline por un problema ya conocido y priorizado.

**Severidad:** Crítica (bloquea el negocio o compromete la seguridad) · Alta (pérdida de datos o funcionalidad principal afectada en ciertas condiciones) · Media (comportamiento incorrecto con alternativa) · Baja (impacto menor o cosmético).

## Resumen

| ID | Título | Severidad | Riesgo | Detectado por | Estado |
|---|---|---|---|---|---|
| DEF-01 | La ruta raíz `/api/inventory` del gateway responde 404 | Baja | R-08 | IT-09 | Abierto |
| DEF-02 | Booking no aplica timeout a las llamadas a Inventory | Alta | R-01 | IT-08, UT-06 | Abierto |
| DEF-03 | Habitación bloqueada sin reserva tras un fallo posterior al bloqueo | Alta | R-04 | IT-06 (causa aislada en UT-07) | Abierto |
| DEF-04 | Validación de `customerName` inconsistente entre UI y API | Media | R-05 | IT-04, UI-04 | Abierto |
| DEF-05 | XSS almacenado en el listado de reservas | **Crítica** | R-06 | UI-07 | Abierto |

---

## DEF-01 – La ruta raíz `/api/inventory` del gateway responde 404

| Campo | Valor |
|---|---|
| Severidad | Baja |
| Componente | Gateway (`src/gateway.js`) |
| Prueba | `tests/integration/gateway.test.js` → `[DEF-01] GET /api/inventory (ruta raíz) devuelve el listado de habitaciones` |

**Pasos para reproducir**
1. `npm run start:test`
2. `GET http://localhost:3000/api/inventory`

**Resultado esperado:** 200 con el listado de habitaciones (el código del gateway pretende mapear `/` a `/rooms`).
**Resultado obtenido:** 404.

**Causa:** el gateway reasigna `req.path`, que en Express es una propiedad de solo lectura (getter). En modo no estricto la asignación se ignora sin error, por lo que se reenvía `/` a Inventory.

**Impacto:** bajo; la UI usa `/api/inventory/rooms`, que funciona. El código es engañoso y la normalización de rutas que intenta no tiene efecto.

**Corrección sugerida:** construir la ruta destino a partir de `req.url` en lugar de reasignar `req.path`.

---

## DEF-02 – Booking no aplica timeout a las llamadas a Inventory

| Campo | Valor |
|---|---|
| Severidad | Alta |
| Componente | Booking API (`src/booking.js`) |
| Pruebas | `tests/integration/booking-inventory-failures.test.js` → `[DEF-02] responde de forma controlada en menos de 3000 ms aunque Inventory tarde 6000 ms` · `tests/unit/inventory-client.test.js` → `UT-06 [DEF-02] cada llamada a Inventory define un límite de tiempo (AbortSignal)` |

**Pasos para reproducir**
1. Iniciar Booking apuntando a un Inventory que tarde en responder (en la prueba: stub con 6 s de demora en `/availability`).
2. `POST /bookings` con datos válidos.

**Resultado esperado:** respuesta controlada (503 `INVENTORY_SERVICE_UNAVAILABLE`) dentro de un tiempo acotado.
**Resultado obtenido:** la solicitud queda esperando mientras Inventory no responda; el cliente de la prueba aborta a los 3 s (`TimeoutError`).

**Causa:** las llamadas `fetch` de `src/inventory-client.js` no definen timeout ni señal de cancelación (aislado en UT-06).

**Impacto:** ante un Inventory lento, las solicitudes de reserva se acumulan, consumen conexiones y memoria de Booking y el usuario no recibe respuesta. Es la causa raíz del riesgo de mayor prioridad (R-01, RPN 27).

**Corrección sugerida:** `fetch(url, { signal: AbortSignal.timeout(2000) })` y, como mejora, un circuit breaker.

---

## DEF-03 – Habitación bloqueada sin reserva tras un fallo posterior al bloqueo

| Campo | Valor |
|---|---|
| Severidad | Alta |
| Componente | Booking API (`src/booking.js`) |
| Pruebas | `tests/integration/booking-inventory-failures.test.js` → `[DEF-03] no deja la habitación bloqueada en Inventory si la reserva no se registra` · `tests/unit/inventory-client.test.js` → `UT-07` (causa) |

**Pasos para reproducir**
1. Inventory (stub con estado) bloquea la habitación en `POST /rooms/R101/reserve` y responde un cuerpo no procesable (simula una respuesta truncada).
2. `POST /bookings` para R101.

**Resultado esperado:** si la reserva no se registra, la habitación vuelve a quedar disponible (compensación).
**Resultado obtenido:** Booking responde 503 y no registra la reserva, pero **la habitación permanece bloqueada** en Inventory.

**Causa:** el cliente HTTP rechaza la respuesta no procesable después de que Inventory ya bloqueó la habitación (UT-07), y Booking no implementa compensación ante ese fallo; además, Inventory no expone una operación para liberar una habitación.

**Impacto:** la habitación queda inutilizable de forma permanente (hasta reiniciar Inventory), sin reserva asociada. Inconsistencia de datos entre servicios.

**Corrección sugerida:** operación de liberación en Inventory invocada por Booking ante fallo (patrón saga/compensación), o reserva idempotente con identificador de solicitud.

---

## DEF-04 – Validación de `customerName` inconsistente entre UI y API

| Campo | Valor |
|---|---|
| Severidad | Media |
| Componente | Booking API (`src/booking.js`) / Frontend (`public/index.html`) |
| Prueba | `tests/integration/booking-inventory-failures.test.js` → `[DEF-04] rechaza un customerName de 1 carácter, igual que la UI (minlength=2)` |

**Pasos para reproducir**
1. `POST /bookings` con `{"customerName": "A", "roomId": "R101", "nights": 2}`.

**Resultado esperado:** 400 `VALIDATION_ERROR`, coherente con la UI, que exige un mínimo de 2 caracteres.
**Resultado obtenido:** 201; la reserva se confirma.

**Causa:** la regla de longitud mínima existe solo en el formulario (`minlength="2"`); la API únicamente verifica que el nombre no esté vacío.

**Impacto:** cualquier cliente que no use la UI (u otra integración) puede registrar datos que la UI considera inválidos. A la inversa, un nombre de solo espacios supera la validación HTML y la API lo rechaza (verificado en UI-04).

**Corrección sugerida:** aplicar la misma regla en la API (longitud mínima tras `trim`) y mantener la validación de la UI como ayuda al usuario.

---

## DEF-05 – XSS almacenado en el listado de reservas

| Campo | Valor |
|---|---|
| Severidad | Crítica |
| Componente | Frontend (`public/app.js`, función `loadBookings`) |
| Prueba | `tests/ui/reserva360.spec.js` → `[DEF-05] un nombre con HTML/JS se muestra como texto y no se ejecuta` (`test.fail`) |

**Pasos para reproducir**
1. `npm run start:test` y abrir la aplicación.
2. Crear una reserva con el nombre `<img src="x" onerror="window.__xss = true">`.
3. Observar el listado de reservas y evaluar `window.__xss` en la consola del navegador.

**Resultado esperado:** el nombre se muestra como texto literal y no se ejecuta código.
**Resultado obtenido:** el listado contiene un elemento `<img>` real y su manejador `onerror` **se ejecuta** (`window.__xss === true`, verificado con Playwright).

**Causa:** `loadBookings` construye las filas con `innerHTML` interpolando `customerName` sin escapar. La API acepta cualquier texto como nombre.

**Impacto:** cualquier visitante anónimo puede almacenar JavaScript que se ejecuta en el navegador de **todas** las personas que abren la aplicación (robo de sesión, modificación de la página, redirecciones). El formulario no requiere autenticación. El ambiente de demostración en Render también lo expone; se acepta porque sus datos están en memoria y se borran al reiniciar, pero el defecto es **bloqueante para un despliegue productivo**.

**Corrección sugerida:** construir las filas con `textContent` / `document.createElement` (o escapar el contenido) y, como defensa adicional, una política Content-Security-Policy que bloquee manejadores inline.
