# Informe de rendimiento con k6 – Reserva360

| Campo | Valor |
|---|---|
| Fecha de ejecución | 2026-12-05 |
| Herramienta | k6 v2.4.0 |
| Escenarios | PERF-01 Smoke · PERF-02 Load · PERF-03 Stress · PERF-04 Spike · PERF-05 Breakpoint (exploratorio) |
| Evidencias | [`performance/results/`](../performance/results/): resumen `.txt`, datos `.json`, dashboard `.html` con gráficas, salida de consola y muestras de CPU/RAM de cada servicio (`.csv`) |
| Riesgos evaluados | R-07 Degradación bajo carga · R-09 Falta de observabilidad ([Test Strategy §4](test-strategy.md#4-análisis-de-riesgos)) |

---

## 1. Resumen ejecutivo

- **Los cuatro escenarios obligatorios cumplen todos los thresholds**, con amplio margen: el p95 más alto de consultas fue 22,3 ms (objetivo < 800 ms) y el del flujo de reserva 131,4 ms (objetivo < 1500 ms). Tasa de errores: 0,00 % en las cinco ejecuciones (más de 130 000 solicitudes).
- **El stress por usuarios virtuales (hasta 60 VUs) no alcanzó el punto de degradación.** Con tiempos de espera realistas, 60 VUs generan ≈ 50 req/s, carga que el sistema absorbe sin esfuerzo.
- Para encontrar el límite se ejecutó una **prueba de punto de quiebre** con tasa de llegada creciente: hasta ≈ 600 req/s la latencia siguió dentro de objetivo, pero **el gateway alcanzó la saturación de CPU** (≈ 100 % de un núcleo desde ≈ 200–250 req/s) mientras Inventory se mantuvo en ≈ 40 % y Booking en 0 %. **El gateway es el cuello de botella** y el primer componente que limitará la capacidad.
- La medición por salto muestra que **el gateway multiplica por 3–6 la latencia** de una consulta simple (≈ 1,3 ms directo frente a 4,4–8,2 ms vía gateway; ≈ 5× en la carga esperada).
- **El escenario Load se repitió en CI (GitHub Actions, Linux):** mismo volumen (±2 %), latencias 4–6 veces menores y el mismo costo relativo del gateway (≈ 5×), lo que confirma que el hallazgo no depende del equipo local.
- **El listado de habitaciones no tiene paginación**: con 1003 habitaciones cada respuesta pesa 118 KB y concentra casi todo el volumen transferido (504 MB en 6 minutos de carga).

---

## 2. Entorno y supuestos

### 2.1 Equipo de ejecución

| Componente | Valor |
|---|---|
| CPU | Intel Core i7-1355U (13.ª gen.) · 10 núcleos / 12 hilos (portátil, serie U de bajo consumo) |
| RAM | 15,5 GB |
| Sistema operativo | Windows 11 Pro |
| Node.js | v24.16.0 |
| Topología | k6 y los tres servicios **en la misma máquina** (red de loopback) |

### 2.2 Supuestos y limitaciones

1. **Ambiente de laboratorio:** los resultados no representan capacidad productiva. La red de loopback no tiene la latencia ni el ancho de banda limitado de una red real.
2. **k6 compite por CPU con la aplicación.** A tasas altas parte de la CPU la consume el propio generador de carga.
3. **Datos en memoria:** no hay base de datos, disco ni red entre servicios, que en un sistema real serían fuentes dominantes de latencia.
4. **Valores de VUs:** se usaron los de referencia del enunciado (20 / 60 / 40). Como el sistema no se degradó con ellos, se añadió PERF-05 en lugar de inflar arbitrariamente los VUs.
5. Las ejecuciones se hicieron una vez por escenario. Para comparar versiones se recomienda repetirlas en las mismas condiciones.
6. **No se ejecutan pruebas de carga contra el ambiente de demostración (Render):** es un plan gratuito con recursos compartidos; se mediría la infraestructura del proveedor y no la aplicación. Allí solo se ejecuta un smoke funcional posterior al despliegue.

---

## 3. Diseño de la suite

### 3.1 Modelo de usuarios

| Tipo de usuario | Proporción | Iteración | Think time |
|---|---|---|---|
| **Consulta** | 75 % de los VUs | `GET /api/inventory/rooms` (listado, como la pantalla inicial) y `GET /api/inventory/rooms/{id}/availability` | 1 s |
| **Reserva** | 25 % de los VUs | `GET …/availability` de una habitación libre y `POST /api/bookings/bookings` | 5 s |
| **Medición por salto** | 1 VU fijo | `GET /rooms/R101` vía gateway y directo a Inventory | 1 s |

Todo el tráfico medido pasa por el **gateway** (puerto de entrada del navegador). La proporción consulta/reserva refleja que la navegación es mucho más frecuente que la conversión.

### 3.2 Datos de prueba

- En `setup()` se restablecen los datos y se siembran **1000 habitaciones** (`PERF-00001…`) mediante los hooks de `TEST_MODE`.
- **Cada reserva usa una habitación distinta**, por lo que no hay respuestas 409 artificiales y se mide el flujo real de creación.
- **Dataset fijo en todos los escenarios:** como el listado devuelve todas las habitaciones, sembrar más en un escenario que en otro cambiaría el tamaño de la respuesta y haría incomparables los resultados.

### 3.3 Métricas y thresholds

| Métrica | Threshold (Quality Gate) | Qué mide |
|---|---|---|
| `http_req_failed` | `rate < 1 %` | Solicitudes fallidas (incluye 4xx y 5xx) |
| `checks` | `rate > 99 %` | Corrección funcional de las respuestas |
| `http_req_duration{flow:query}` | `p(95) < 800 ms` | Consultas GET |
| `http_req_duration{flow:booking}` | `p(95) < 1500 ms` | Creación de reserva (POST) |
| `booking_flow_duration` (Trend propia) | `p(95) < 1500 ms` | Flujo de reserva completo (GET y POST) |

**Métricas adicionales:** `http_reqs` (throughput), contadores propios de **conflictos 409** (error funcional), **errores 5xx/red** (saturación) y **dataset agotado** (límite del entorno), y la latencia **por salto** (`hop:gateway` frente a `hop:direct`).

### 3.4 Escenarios

| ID | Escenario | Perfil | Duración | Ejecución en CI |
|---|---|---|---|---|
| PERF-01 | Smoke | 1 VU constante | 1 min | Cada PR y push (bloqueante) |
| PERF-02 | Load | Rampa a 20 VUs (15 + 5), meseta 4 min, descenso | 6 min | Push a `main` / programado |
| PERF-03 | Stress | Escalones 10 → 20 → 40 → 60 VUs, 1 min cada uno | 9 min | Manual |
| PERF-04 | Spike | 5 VUs → 40 VUs en 10 s, 1 min de pico, recuperación 1,5 min | 3,5 min | Manual |
| PERF-05 | Breakpoint | Tasa de llegada 10 → 300 iteraciones/s sin think time; se detiene al incumplir objetivos | 6 min | Manual |

---

## 4. Resultados

### 4.1 Volumen y errores

| Escenario | VUs máx. | http_reqs | Throughput | http_req_failed | checks | Reservas | 409 | 5xx/red |
|---|---|---|---|---|---|---|---|---|
| Smoke | 1 | 58 | 0,91 req/s | 0,00 % | 100 % | 9 | 0 | 0 |
| Load | 21 | 10 128 | 27,87 req/s | 0,00 % | 100 % | 301 | 0 | 0 |
| Stress | 61 | 26 922 | 49,70 req/s | 0,00 % | 100 % | 797 | 0 | 0 |
| Spike | 41 | 5 840 | 27,72 req/s | 0,00 % | 100 % | 166 | 0 | 0 |
| Breakpoint | 50 | 81 602 | 226,51 req/s (pico ≈ 600) | 0,00 % | 100 % | N/A | 0 | 0 |

### 4.2 Tiempos de respuesta (ms)

| Escenario | Flujo | avg | p(90) | p(95) | p(99) | max |
|---|---|---|---|---|---|---|
| Smoke | Consultas (GET) | 9,5 | 20,8 | 26,5 | 51,1 | 59,2 |
| | Creación de reserva (POST) | 36,0 | 69,8 | 121,5 | 162,8 | 173,1 |
| | Flujo de reserva completo | 45,7 | 81,8 | 131,4 | 171,1 | 181,0 |
| Load | Consultas (GET) | 8,1 | 15,0 | 22,3 | 43,2 | 545,9 |
| | Creación de reserva (POST) | 8,8 | 14,3 | 19,1 | 39,1 | 48,2 |
| | Flujo de reserva completo | 15,6 | 24,0 | 37,0 | 61,0 | 132,0 |
| Stress | Consultas (GET) | 6,2 | 12,0 | 18,5 | 34,5 | 139,6 |
| | Creación de reserva (POST) | 7,2 | 12,8 | 18,8 | 34,7 | 43,5 |
| | Flujo de reserva completo | 12,1 | 21,4 | 29,0 | 44,1 | 53,0 |
| Spike | Consultas (GET) | 5,2 | 9,6 | 14,9 | 31,1 | 68,1 |
| | Creación de reserva (POST) | 6,3 | 10,5 | 12,0 | 24,6 | 32,8 |
| | Flujo de reserva completo | 11,1 | 18,0 | 22,8 | 36,8 | 48,0 |
| Breakpoint | Consultas (GET) | 3,2 | 5,8 | 7,8 | 20,3 | 167,9 |

### 4.3 Thresholds

| Threshold | Smoke | Load | Stress | Spike | Breakpoint |
|---|---|---|---|---|---|
| `http_req_failed < 1 %` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `checks > 99 %` | ✅ | ✅ | ✅ | ✅ | ✅ |
| p95 consultas < 800 ms | ✅ 26,5 | ✅ 22,3 | ✅ 18,5 | ✅ 14,9 | ✅ 7,8 |
| p95 creación de reserva < 1500 ms | ✅ 121,5 | ✅ 19,1 | ✅ 18,8 | ✅ 12,0 | N/A |
| p95 flujo de reserva < 1500 ms | ✅ 131,4 | ✅ 37,0 | ✅ 29,0 | ✅ 22,8 | N/A |

No hubo incumplimientos que explicar. Los umbrales son objetivos de laboratorio; que se cumplan con amplio margen en este entorno no implica que se cumplirían en producción (ver §2.2).

### 4.4 Medición por salto (R-09)

Misma consulta (`GET /rooms/R101`) a través del gateway y directa a Inventory:

| Escenario | Directo avg / p95 | Vía gateway avg / p95 | Factor (avg) |
|---|---|---|---|
| Smoke | 1,3 / 1,9 ms | 8,2 / 11,2 ms | ≈ 6× |
| Load | 1,2 / 3,0 ms | 6,5 / 13,4 ms | ≈ 5× |
| Stress | 1,3 / 3,5 ms | 4,9 / 11,3 ms | ≈ 4× |
| Spike | 1,3 / 4,5 ms | 4,4 / 10,0 ms | ≈ 3× |

### 4.5 Repetición del escenario Load en CI (GitHub Actions)

El escenario Load se ejecutó también en el workflow `Reserva360 Performance` (runner `ubuntu-latest`, Node.js 22), sin cambios en el script:

| Métrica | Local (Windows, portátil) | CI (Linux, GitHub Actions) |
|---|---|---|
| http_reqs / throughput | 10 128 · 27,87 req/s | 10 292 · 28,39 req/s |
| http_req_failed / checks | 0,00 % / 100 % | 0,00 % / 100 % |
| Reservas confirmadas | 301 | 302 |
| p95 consultas (GET) | 22,3 ms | 4,5 ms |
| p95 creación de reserva (POST) | 19,1 ms | 4,4 ms |
| p95 flujo de reserva completo | 37,0 ms | 6,0 ms |
| Máximo de consultas | 545,9 ms | 10,4 ms |
| Detalle de habitación: directo / vía gateway (avg) | 1,2 / 6,5 ms (≈ 5×) | 0,3 / 1,4 ms (≈ 4,7×) |
| Thresholds | 5/5 ✅ | 5/5 ✅ |

**Interpretación:**
- **El volumen generado es prácticamente idéntico** (±2 %), lo que confirma que el modelo de carga es reproducible: con think time, el throughput lo determina el script, no el entorno.
- **Las latencias absolutas son 4–6 veces menores en CI.** El runner Linux no ejecuta el resto de procesos de un portátil de uso diario (navegador, antivirus, ahorro de energía), y Node.js suele rendir mejor en Linux. Esto confirma que las latencias absolutas dependen del entorno y no deben compararse entre equipos distintos (§2.2).
- **El costo relativo del gateway se mantiene (≈ 5×) en ambos entornos.** El hallazgo del cuello de botella no es un artefacto del equipo local.
- El máximo aislado de 545,9 ms observado en local no aparece en CI (10,4 ms), lo que refuerza la hipótesis de una pausa puntual del entorno local (§5.1).

### 4.6 Smoke en CI como Quality Gate (QG-5)

El smoke se ejecuta en **cada pull request y push a `main`**; sus thresholds deciden si el cambio puede integrarse. Se comparó una ejecución normal con el PR #2, que introduce una demora artificial de 2 s al registrar una reserva:

| Métrica | Ejecución normal en CI | PR #2 (regresión intencional) |
|---|---|---|
| http_req_failed / checks | 0,00 % / 100 % | 0,00 % / 100 % |
| p95 consultas (GET) | 4,1 ms ✅ | 4,2 ms ✅ |
| p95 creación de reserva (POST) | 32,6 ms ✅ | ≈ 2 040 ms ❌ (> 1500 ms) |
| p95 flujo de reserva completo | 36,2 ms ✅ | ≈ 2 100 ms ❌ (> 1500 ms) |
| Resultado | Quality Gate aprobado | **Merge bloqueado** |

La regresión no produjo errores ni respuestas incorrectas, por lo que ninguna prueba funcional la habría detectado: solo los thresholds de rendimiento por flujo la bloquearon. Las métricas separadas por flujo fueron decisivas: el p95 de las consultas no cambió y un threshold global habría diluido la degradación.

### 4.7 Recursos del servidor

Muestras de CPU y memoria de cada proceso (`server-resources*.csv`; CPU expresada como porcentaje de **un** núcleo).

**Load, Stress y Spike** (≈ 19 min):

| Servicio | CPU total consumida | CPU pico | Memoria (mín. → máx.) |
|---|---|---|---|
| Gateway | 115,6 s | 28 % | 63,9 → 188,5 MB |
| Inventory | 43,6 s | 11 % | 53,3 → 65,8 MB |
| Booking | 4,8 s | 1 % | 60,8 → 72,6 MB |

**Breakpoint** (inicio 12:33:18; cada valor es el promedio de los ≈ 30–45 s previos; la tasa indicada es la aproximada en ese tramo según la rampa lineal de cada escalón):

| Hora | Gateway | Inventory | Booking |
|---|---|---|---|
| 12:34:00 (≈ 20 it/s ≈ 40 req/s) | 21 % · 80 MB | 7 % | 0 % |
| 12:35:21 (≈ 50 it/s ≈ 100 req/s) | 45 % · 107 MB | 17 % | 0 % |
| 12:36:45 (≈ 100–125 it/s ≈ 200–250 req/s) | 96 % · 137 MB | 36 % | 0 % |
| 12:38:15 (≈ 175–200 it/s ≈ 350–400 req/s) | 108 % · 151 MB | 38 % | 0 % |
| 12:39:00 (≈ 250–300 it/s ≈ 500–600 req/s) | **118 % · 190 MB** | 40 % | 0 % |

---

## 5. Análisis

### 5.1 Comportamiento bajo carga esperada (Load)

Con 20 VUs el sistema es estable: 0 errores, p95 de consultas de 22,3 ms y del flujo de reserva de 37,0 ms, muy por debajo de los objetivos. El máximo aislado de 545,9 ms en consultas no se repitió en ningún otro escenario (stress: 139,6 ms con el triple de carga) y el p99 fue de 43,2 ms. Es compatible con una pausa puntual (recolección de basura o arranque en frío), no con degradación sostenida.

### 5.2 Punto de degradación (Stress y Breakpoint)

**El stress no encontró el punto de degradación.** Entre 20 y 60 VUs el throughput creció de 27,9 a 49,7 req/s y la latencia **no aumentó** (el p95 incluso bajó). El motivo es el modelo de carga: en un modelo cerrado con think time cada VU genera ≈ 1 req/s, por lo que 60 VUs representan una carga baja para este sistema.

Por eso se agregó **PERF-05 Breakpoint** con un modelo **abierto** (tasa de llegada fija, independiente del tiempo de respuesta):

- Hasta ≈ 600 req/s (300 iteraciones/s) la latencia siguió dentro de objetivo (p95 global 7,8 ms) y sin errores; k6 no descartó iteraciones (`dropped_iterations = 0`).
- **El gateway alcanzó la saturación de CPU** a partir de ≈ 100–125 iteraciones/s (≈ 200–250 req/s): 96–118 % de un núcleo. Node.js ejecuta el código de la aplicación en un único hilo, por lo que ≈ 100 % de un núcleo es su límite práctico; el excedente corresponde a hilos auxiliares (recolección de basura, E/S).
- En ese mismo momento **Inventory usaba ≈ 40 % y Booking 0 %**.

**Conclusión:** en este equipo el flujo de consulta soporta al menos ≈ 600 req/s dentro de objetivo, y **el gateway es el primer recurso que se agota**. Superado ese punto, la latencia debería crecer de forma no lineal porque las solicitudes empiezan a esperar en la cola del event loop del gateway. No se aumentó más la tasa porque k6, en la misma máquina, empezaría a competir por la CPU y la medición dejaría de ser fiable.

### 5.3 Reacción ante picos (Spike)

Pasar de 5 a 40 VUs en 10 s no produjo errores ni degradación (p95 de consultas 14,9 ms). Tras el pico, la latencia permaneció en los mismos valores: **el sistema absorbe y se recupera de un pico de esta magnitud sin efectos visibles**.

### 5.4 Cuellos de botella identificados

| # | Cuello de botella | Evidencia | Impacto |
|---|---|---|---|
| 1 | **Gateway** (proxy en un único proceso Node.js) | 3–6× más latencia que la llamada directa; único servicio que llega a saturación de CPU; consume ≈ 2,7× la CPU de Inventory. Recibe la respuesta completa (`upstream.text()`) antes de reenviarla, lo que retiene en memoria cada respuesta de 118 KB | Limita la capacidad de todo el sistema: todo el tráfico del navegador pasa por él |
| 2 | **Listado sin paginación** | 118 KB por respuesta con 1003 habitaciones; 504 MB transferidos en 6 min de carga y 4,6 GB en el breakpoint | Hoy no afecta a la latencia en loopback, pero en una red real el ancho de banda y la serialización JSON escalarían linealmente con el inventario |
| 3 | **Memoria del gateway** | Crece de ≈ 64 a ≈ 190 MB bajo carga y queda en ≈ 168 MB al terminar | Observación no concluyente: puede ser el comportamiento normal del heap de V8, que no devuelve memoria inmediatamente. Una prueba **soak** confirmaría o descartaría una fuga |

**Booking no es un cuello de botella**: su trabajo es mínimo (validar y registrar) y la latencia del flujo de reserva está dominada por los saltos de red hacia Inventory y por el gateway.

### 5.5 Clasificación de errores

| Categoría | Observado | Interpretación |
|---|---|---|
| Errores funcionales (409) | 0 | El diseño de datos (una habitación distinta por reserva) evitó conflictos artificiales |
| Saturación (5xx, errores de red) | 0 | No se alcanzó un nivel de carga que provocara rechazos |
| Limitaciones del entorno | Dataset agotado: 0. k6 en la misma máquina | Se detuvo el breakpoint antes de que k6 distorsionara la medición |

### 5.6 Observaciones adicionales

- **La latencia disminuye al aumentar la carga** (p95 de reserva: 121,5 ms en smoke frente a 19,1 ms en load). Hipótesis: el smoke tiene pocas muestras (9 reservas) en frío, antes de que el compilador JIT de V8 optimice el código; con carga sostenida las conexiones se reutilizan y la CPU del portátil mantiene una frecuencia más alta (turbo).
- **El defecto DEF-02 (sin timeout hacia Inventory) no se manifestó** porque Inventory nunca se volvió lento. Las pruebas de carga no sustituyen a la prueba de integración IT-08, que lo detecta de forma determinista.

---

## 6. Recomendaciones

| Prioridad | Recomendación | Riesgo / hallazgo |
|---|---|---|
| Alta | **Escalar el gateway horizontalmente** (varias instancias detrás de un balanceador, o `cluster` de Node.js) o reemplazarlo por un proxy dedicado (Nginx, Envoy) | Cuello de botella #1 |
| Alta | **Reenviar las respuestas en streaming** en el gateway (`pipe` del cuerpo) en lugar de leerlas completas con `upstream.text()` | Cuello de botella #1 y #3 |
| Alta | **Paginación y filtros en `GET /rooms`** (p. ej. `?available=true&page=1&size=20`) | Cuello de botella #2 |
| Media | Añadir **timeout y circuit breaker** en Booking → Inventory antes de exponer el sistema a carga real | DEF-02, R-01 |
| Media | Ejecutar una **prueba soak** (10 VUs, ≥ 15 min) para confirmar o descartar el crecimiento de memoria del gateway | Cuello de botella #3 |
| Media | **Observabilidad en los servicios:** logs estructurados con `requestId` y métricas de latencia por endpoint | R-09 |
| Baja | Ejecutar las pruebas de carga con k6 en una **máquina separada** y repetir cada escenario al menos 3 veces | Limitaciones §2.2 |

---

## 7. Cómo reproducir

```bash
# Terminal 1: servicios en modo pruebas (gateway en 3000 por defecto)
npm run start:test

# Terminal 2: escenarios
npm run perf:smoke
npm run perf:load
npm run perf:stress
npm run perf:spike
npm run perf:breakpoint
```

Si el gateway usa otro puerto: `$env:PORT="3100"; npm run start:test` y `k6 run -e BASE_URL=http://127.0.0.1:3100 performance/scenarios/smoke.js`.

Cada ejecución genera en `performance/results/`: `<escenario>-summary.txt` (resumen), `<escenario>-summary.json` (datos completos) y `<escenario>-report.html` (dashboard con gráficas; abrir en el navegador).
