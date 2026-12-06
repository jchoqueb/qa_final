# Guion de la presentación técnica – Reserva360

Duración objetivo: **12–15 minutos** de exposición + preguntas. Cada bloque indica qué mostrar, qué decir y el mensaje clave.

## Agenda y tiempos

| # | Bloque | Duración | Acumulado | Criterio de la rúbrica |
|---|---|---|---|---|
| 1 | Contexto y objetivo | 1 min | 1:00 | — |
| 2 | Análisis de riesgos | 2 min | 3:00 | Test Strategy (15 %) |
| 3 | Unitario, integración y contrato | 3 min | 6:00 | Integración (15 %) · Contrato (15 %) |
| 4 | UI | 1,5 min | 7:30 | UI (15 %) |
| 5 | Rendimiento | 3 min | 10:30 | k6 (20 %) |
| 6 | Pipeline y Quality Gates | 2,5 min | 13:00 | CI/CD (15 %) |
| 7 | Conclusiones | 1 min | 14:00 | README y presentación (5 %) |

Si el tiempo se acorta, recortar primero el bloque 4 (mostrar solo UI-07) y la ejecución en vivo del bloque 3 (usar la salida ya ejecutada). **No recortar el bloque 5**: es el de mayor peso.

## Preparación previa

**El día anterior**
- [ ] `npm ci` y `npx playwright install chromium` ejecutados.
- [ ] `npm test` completo en verde; además genera `playwright-report` para mostrarlo.
- [ ] Badges del README en verde y los PR #1, #2 y #3 cerrados sin merge.
- [ ] Ensayo cronometrado al menos una vez.

**Antes de empezar**
- [ ] Pestañas abiertas, en este orden:
  1. README en GitHub (arquitectura).
  2. `docs/test-strategy.md` §4.2.
  3. `performance/results/stress-report.html` y `breakpoint-report.html`.
  4. *Actions* (run verde).
  5. PR #1, PR #3 y PR #2.
  6. *Settings → Branches* (regla de `main`).
  7. PR #4 (cambio integrado por el flujo protegido).
- [ ] Ejecutar una vez `npm run test:integration` para "calentar" (la primera ejecución es más lenta).
- [ ] Terminal en la carpeta del proyecto, letra grande y notificaciones silenciadas.
- [ ] Las demos en vivo (`test:integration`, `test:contract`, `test:ui`) usan puertos propios y no necesitan el puerto 3000. Solo `npm start` lo usa.
- [ ] Plan B: si falla la red o el equipo, usar las capturas de `docs/evidencias/` y los resúmenes de `performance/results/`.

---

## 1. Contexto y objetivo (1 min)

**Mostrar:** diagrama de arquitectura del README.

**Frase de apertura:** "Reserva360 tiene tres servicios y una dependencia crítica: si Inventory falla o cambia su API, Booking deja de funcionar. Nuestro trabajo no fue desarrollar, sino responder con evidencia una pregunta: ¿esta aplicación se puede liberar?"

- Reserva360: tres servicios Node.js (Gateway, Inventory, Booking); Booking depende de Inventory.
- Reto: **evaluar la calidad en cuatro niveles** y automatizar la decisión de entrega.

**Mensaje clave:** "Diseñamos una estrategia guiada por riesgos y la convertimos en un pipeline que bloquea la entrega cuando la calidad no se cumple".

## 2. Análisis de riesgos (2 min)

**Mostrar:** Test Strategy §4.2 (tabla RPN) y §4.4 (riesgo residual).

- 9 riesgos de producto evaluados con **FMEA: Probabilidad × Impacto × Detectabilidad**. Cada puntuación se apoya en evidencia del código.
- El riesgo más alto es R-01 (RPN 27): Booking llama a Inventory **sin timeout**. Se confirmó como DEF-02.
- La detectabilidad desempata: una ruptura de contrato o un XSS son invisibles sin pruebas automatizadas.
- Revisión honesta de R-03 (doble reserva): bajó a Media porque Inventory revalida de forma atómica.
- Separación entre riesgos de **producto** y del **proyecto de pruebas**.

**Mensaje clave:** "Cada prueba existe porque mitiga un riesgo; la trazabilidad está en la §11".

## 3. Unitario, integración y contrato (3 min)

**Mostrar:** `tests/integration/booking-inventory-failures.test.js` (stub) y la ejecución en vivo:

```bash
npm run test:unit -- --verbose
npm run test:integration -- --verbose
npm run test:contract
```

- **Unitarias selectivas:** 10 pruebas en < 1 s, solo sobre el cliente HTTP de Booking (riesgos R-01, R-02 y R-04). Aíslan la causa exacta de DEF-02 (sin timeout) y DEF-03 (JSON inválido tras bloquear la habitación). Corren en QG-1, antes que todo lo demás.
- 40 pruebas de integración en ≈ 9 s, con servicios reales y un **stub** de Inventory para simular caídas, latencia y respuestas corruptas.
- Las aserciones verifican **efectos** en ambos servicios, no solo el código HTTP.
- Concurrencia: 5 solicitudes simultáneas → exactamente una 201.
- **Pact:** 6 contratos. El mock del consumidor se verifica contra el proveedor real; por eso no puede quedar desactualizado.
- Validación de las pruebas con **mutaciones**: el mutante "ignorar la disponibilidad" solo lo detectó IT-10 (con el stub).

**Mensaje clave:** "Los defectos se documentan como pruebas `test.failing`: el pipeline sigue verde, pero el defecto queda registrado y ejecutable".

**Plan B:** si la ejecución en vivo falla o tarda, mostrar el reporte JUnit del artifact del run verde.

## 4. UI (1,5 min)

**Mostrar:** reporte de Playwright (`npx playwright show-report`) y el test de UI-07.

- 12 escenarios, selectores accesibles (`getByLabel`, `getByRole`), Page Object, sin esperas fijas, datos restablecidos antes de cada prueba.
- **DEF-05 – XSS almacenado (crítico):** un nombre con `<img onerror=…>` ejecuta código en el navegador de todos los usuarios.

**Mensaje clave:** "La UI encontró el defecto más grave del proyecto, y ninguna prueba de API lo habría detectado: la API guarda el texto correctamente; el problema está en cómo el navegador lo muestra".

## 5. Rendimiento (3 min)

**Mostrar:** `performance/results/stress-report.html`, el informe k6 §4–§5 y `breakpoint-report.html`.

- Modelo de usuarios 75 % consulta / 25 % reserva; dataset fijo de 1000 habitaciones; métricas separadas por flujo.
- Smoke, Load, Stress y Spike: **todos los thresholds cumplidos, 0 % errores en más de 130 000 solicitudes**.
- **Hallazgo:** el stress a 60 VUs no degradó el sistema (≈ 50 req/s). En lugar de inflar VUs se diseñó un **breakpoint** con modelo abierto: hasta ≈ 600 req/s sin incumplir, pero el **gateway llegó al 100 % de CPU** mientras Inventory estaba al 40 % y Booking al 0 %.
- La medición por salto confirma que el gateway multiplica por ≈ 5 la latencia, en local y en CI.

**Mensaje clave:** "No escondimos que el stress no encontró el límite: cambiamos el modelo de carga y encontramos el cuello de botella".

## 6. Pipeline y Quality Gates (2,5 min)

**Mostrar:** Actions → run verde (grafo + tabla del Quality Gate) → los 3 PR rojos → *Settings → Branches* → PR #2 bloqueado.

- Integración y contrato en paralelo; UI espera a ambos; smoke al final; el job **Quality Gate** consolida todo y es el check obligatorio de `main`.
- Demostración de bloqueo:
  - PR #1 → integración.
  - PR #3 → contrato (y la integración muestra el impacto real: se rechazan todas las reservas).
  - **PR #2 → todas las pruebas funcionales pasan, pero el smoke bloquea por rendimiento.**
- Protección de `main` (captura 08c): PR obligatorio + check `Quality Gate` requerido, sin excepción para administradores. En el PR #2 el botón *Merge* queda deshabilitado (captura 07). Antes de activar la regla el botón estaba disponible (captura 07a).
- Camino feliz: el PR #4 (evidencias de la protección) se integró por el flujo *rama → PR → Quality Gate ✅ → merge*.
- Artifacts en cada ejecución; load nocturno (QG-6); stress, spike y breakpoint bajo demanda.

**Mensaje clave:** "Sin protección de rama, el pipeline solo avisa; con ella, bloquea. Y bloquea por fallos funcionales, de contrato, de interfaz y de rendimiento".

## 7. Conclusiones (1 min)

**Mostrar:** Test Strategy §12.5.

- 69 pruebas automatizadas en verde y 5 defectos reales, todos anticipados por el análisis de riesgos.
- Cada nivel encontró algo que los demás no habrían detectado: integración → timeout e inconsistencia; contrato → rupturas de API; UI → XSS; rendimiento → cuello de botella del gateway.
- Recomendación: **no liberar a producción** hasta corregir DEF-05, DEF-02 y DEF-03; escalar el gateway y paginar el listado.

**Frase de cierre:** "La respuesta a la pregunta inicial es: hoy **no** se puede liberar. Y el pipeline no dejará pasar ningún cambio que empeore la situación".

---

## Cifras clave (para memorizar)

| Dato | Valor |
|---|---|
| Riesgos de producto | 9 (3 Críticos, 3 Altos, 2 Medios, 1 Bajo) · RPN máximo 27 (R-01) |
| Pruebas automatizadas | 69 = 10 unitarias + 40 integración + 6 contrato + 1 verificación del proveedor + 12 UI |
| Defectos | 5: DEF-05 crítico (XSS), DEF-02 y DEF-03 altos, DEF-04 medio, DEF-01 bajo |
| Quality Gates | 6: QG-1 a QG-5 bloqueantes en cada PR; QG-6 (load) es una alerta después de integrar |
| Thresholds del smoke | errores < 1 %, checks > 99 %, p95 consultas < 800 ms, p95 reserva < 1500 ms |
| Load | 27,9 req/s · p95 consultas 22,3 ms · 0 % errores |
| Breakpoint | ≈ 600 req/s pico sin incumplir; gateway al 96–118 % de CPU |
| Costo del gateway | ≈ 5× la latencia de una llamada directa |

---

## Preguntas frecuentes y respuestas

### Estrategia y alcance

**¿Por qué tan pocas pruebas unitarias?**
Porque se aplicaron **solo donde aportan**: lógica aislable que mitiga un riesgo Crítico o Alto. La única pieza que cumple ambas condiciones es el cliente HTTP de Booking (R-01, R-02, R-04): 10 pruebas en menos de 1 s, validadas con 6 mutaciones. El resto del riesgo está en la colaboración entre servicios, así que la base de la estrategia es integración y contrato (distribución *honeycomb*, habitual en microservicios). La validación de datos (R-05, riesgo Medio) se cubre desde la API con 14 casos inválidos y valores límite.

**¿Qué aportan las unitarias que no aporte la integración?**
Precisión y velocidad. IT-08 demuestra que Booking se cuelga si Inventory es lento; UT-06 señala la línea exacta: `fetch` sin `AbortSignal`. IT-06 demuestra que la habitación queda bloqueada; UT-07 muestra la causa: el cliente rechaza un cuerpo no JSON después de que Inventory ya reservó. Además, corren en QG-1 y dan feedback antes que cualquier otra suite.

**¿Modificaron la aplicación? ¿No era solo probarla?**
Solo se hicieron cambios de **testabilidad**, sin alterar la lógica de negocio:
1. Hooks `/__test/*` que existen únicamente con `TEST_MODE=true`; en modo normal responden 404.
2. Extracción del cliente HTTP de Booking a `inventory-client.js` para Pact, verificada con las 40 pruebas de integración antes y después.
3. Puerto del gateway configurable.

Los defectos encontrados **no** se corrigieron, a propósito.

**Si encontraron defectos críticos, ¿por qué no los corrigieron?**
El objetivo era evaluar la calidad y dar una recomendación de entrega, no desarrollar. Cada defecto quedó documentado en `defectos.md` con pasos de reproducción, causa, impacto y propuesta de corrección, y con una prueba ejecutable que avisará cuando se corrija. La decisión documentada es **no liberar** hasta corregir los de severidad crítica y alta.

### Integración y contrato

**¿Por qué `test.failing` en lugar de dejar la prueba en rojo?**
Una prueba roja permanente bloquearía todos los PR por un problema ya conocido y priorizado, y el equipo terminaría ignorando el pipeline. `test.failing` mantiene el gate útil, documenta el defecto de forma ejecutable y **falla cuando alguien lo corrige**, obligando a convertirla en prueba normal.

**¿El mock de Pact no tiene el mismo problema que cualquier mock?**
No: lo que se declara en el mock del consumidor se convierte en el contrato, y el proveedor real debe cumplirlo en su propia verificación. Se demostró con 4 cambios incompatibles, todos detectados (incluido un cambio de formato de fecha que una validación superficial habría dejado pasar).

**Si ya tienen pruebas de integración, ¿para qué Pact?**
Responden preguntas distintas:
- La integración verifica que **esta versión** de ambos servicios funciona junta, y necesita levantar los dos.
- El contrato permite que cada equipo verifique **por separado**, antes de desplegar, que no rompe al otro.

En el PR #3 fallaron ambas: el contrato señaló la causa exacta (*missing key: available*) y la integración mostró el impacto (todas las reservas rechazadas).

### Rendimiento

**¿Por qué sembrar 1000 habitaciones y no más?**
El listado no tiene paginación: más habitaciones significan respuestas más grandes. Con un dataset fijo todos los escenarios son comparables. 1000 alcanza para el número de reservas de cada escenario (el contador "dataset agotado" fue 0 en todos).

**Los thresholds (800 ms / 1500 ms) parecen muy holgados frente a un p95 de 20 ms. ¿No son inútiles?**
Son los objetivos de servicio definidos para el laboratorio y representan lo que el usuario tolera, no una medición del sistema actual. Su utilidad se demostró en el PR #2: una demora de 2 s se detectó y bloqueó el merge. Con una línea base estable, el siguiente paso sería agregar un umbral de **regresión relativa** (p. ej., no empeorar más de un 20 % respecto de la línea base) para detectar degradaciones más pequeñas.

**¿Por qué la latencia baja cuando sube la carga?**
El smoke tiene pocas muestras en frío, antes de que el JIT de V8 optimice el código. Con carga sostenida, las conexiones se reutilizan y la CPU mantiene una frecuencia más alta.

Además, en CI las latencias absolutas fueron 4–6 veces menores que en el portátil. Por eso no se comparan latencias absolutas entre entornos; el costo relativo del gateway (≈ 5×) se mantuvo en ambos.

**k6 corre en la misma máquina que la aplicación. ¿Eso no distorsiona la medición?**
Sí, y está declarado como limitación. Por eso el breakpoint se detuvo en ≈ 600 req/s: más allá, k6 competiría por la CPU con el sistema bajo prueba. Para el smoke en CI es aceptable, porque su objetivo es detectar regresiones grandes, no medir capacidad. La recomendación es ejecutar k6 en una máquina separada.

**¿Por qué el load (QG-6) no bloquea el merge?**
Dura 6 minutos, así que se ejecuta después de integrar en `main` y cada noche. En cada PR se ejecuta el smoke, que sí bloquea. El enunciado recomienda exactamente esa distribución. El load actúa como alerta temprana de degradación.

### Pipeline

**¿Por qué el job Quality Gate depende de todos los jobs y no solo del último?**
Porque necesita leer el resultado de **cada uno** para publicar la tabla resumen. Con `if: always()` se ejecuta aunque un job anterior falle o se omita. Además, la rama protegida exige un único check estable (`Quality Gate`), en lugar de una lista que habría que actualizar cada vez que se agrega un job.

**¿Por qué la protección de rama no exige aprobaciones?**
El proyecto lo desarrolla una persona y GitHub no permite aprobar el propio PR; exigir aprobación impediría todo merge. En un equipo real se exigiría al menos una revisión. La regla sí es estricta en lo que importa: PR obligatorio, Quality Gate requerido y sin excepción para administradores.

**¿Por qué el deploy está inactivo?**
El enunciado lo plantea como opcional. El job está implementado: solo se ejecuta en `main` y después del Quality Gate. Sin el secreto `RENDER_DEPLOY_HOOK` se omite con un aviso; para activarlo basta con configurar el secreto.

**¿Cómo garantizan que las pruebas no son inestables?**
- Reset de datos antes de cada prueba.
- Puertos dinámicos o dedicados.
- Ejecución serial donde hay estado compartido.
- Aserciones con espera automática, sin `sleep`.
- En CI, un reintento que marca como *flaky* (no oculta) cualquier prueba UI inestable.

No se observaron variaciones en las ejecuciones realizadas.

### Cierre

**¿Qué harían con más tiempo?**
- Corregir los defectos en una rama y mostrar cómo los `test.failing` se convierten en pruebas normales.
- Una prueba soak para confirmar o descartar el crecimiento de memoria del gateway.
- Publicar los contratos en un Pact Broker con `can-i-deploy`.
- Ejecutar k6 en una máquina separada y agregar umbrales de regresión relativa.

---

## Consejos para la defensa

- Ante una pregunta difícil, responder con **evidencia concreta** (una prueba, una captura, una cifra), no con generalidades.
- Si no se sabe algo, decirlo y explicar cómo se averiguaría: es preferible a inventar.
- Reconocer las limitaciones antes de que las señalen: k6 en la misma máquina, thresholds de laboratorio, deploy inactivo. Presentarlas como decisiones conscientes suma puntos.
- Mantener el hilo conductor: **riesgo → prueba → gate → decisión de entrega**.
