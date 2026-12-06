# Guion de la presentación técnica – Reserva360

**Duración:** 14 minutos de exposición y preguntas.
**Pregunta que guía la presentación:** *¿Reserva360 se puede liberar?*
**Hilo conductor:** riesgo → prueba → Quality Gate → decisión de entrega.

Cada bloque indica qué mostrar, qué decir, el mensaje clave y la frase de transición al bloque siguiente.

---

## Agenda y tiempos

| # | Bloque | Duración | Acumulado | Criterio de la rúbrica |
|---|---|---|---|---|
| 1 | Contexto y pregunta | 1 min | 1:00 | N/A |
| 2 | Estrategia guiada por riesgos | 2 min | 3:00 | Test Strategy (15 %) |
| 3 | Unitario, integración y contrato | 3 min | 6:00 | Integración (15 %) · Contrato (15 %) |
| 4 | UI | 1,5 min | 7:30 | UI (15 %) |
| 5 | Rendimiento | 3 min | 10:30 | k6 (20 %) |
| 6 | Pipeline, Quality Gates y despliegue | 2,5 min | 13:00 | CI/CD (15 %) |
| 7 | Conclusiones y recomendación | 1 min | 14:00 | README y presentación (5 %) |

**Si el tiempo se acorta:**
1. En el bloque 4, mostrar solo UI-07.
2. En el bloque 3, mostrar la salida ya ejecutada en lugar de correr las pruebas en vivo.
3. **No recortar el bloque 5:** es el de mayor peso en la rúbrica.

---

## Diapositivas sugeridas

Una diapositiva por idea; la evidencia se muestra en vivo o con las capturas de `docs/evidencias/`.

| # | Título | Contenido | Visual |
|---|---|---|---|
| 1 | ¿Reserva360 se puede liberar? | Proyecto, autor, módulo | Título y URL de la demo |
| 2 | El sistema bajo prueba | 3 servicios; Booking depende de Inventory | Diagrama de arquitectura del README |
| 3 | Riesgos primero | 9 riesgos FMEA (P × I × D); top 3: R-01 timeout (27), R-02 contrato (18), R-06 XSS (18) | Tabla RPN (§4.2) o mapa de calor (§4.5) |
| 4 | Una prueba por cada riesgo | Niveles y responsabilidades; 30 pruebas automatizadas (69 casos) | Pirámide de §5 |
| 5 | Unitario e integración | 7 unitarias (< 1 s, 100 % de cobertura del cliente) · 10 de integración con stub | Salida de `npm run test:unit` / `test:integration` |
| 6 | Contratos | 6 interacciones Pact; 4 rupturas detectadas | Fragmento del pact JSON |
| 7 | UI y el defecto más grave | 7 pruebas Playwright (12 casos); DEF-05 XSS almacenado | Reporte de Playwright / UI-07 |
| 8 | Rendimiento | 4 escenarios y breakpoint; 0 % errores en > 130 000 solicitudes | Dashboard de stress |
| 9 | Encontramos el cuello de botella | Gateway al 100 % de CPU; ≈ 5× de latencia | `breakpoint-report.html` y tabla de recursos (`informe-k6.md` §4.7) |
| 10 | El pipeline decide | 6 gates; 3 PR bloqueados por razones distintas | Grafo verde y grafos rojos (capturas 11, 04, 05, 06) |
| 11 | Bloquear y desplegar | Protección de `main` y deploy a Render con smoke posterior | Capturas 07, 08c, 10 y 10c |
| 12 | Respuesta: hoy no | 5 defectos; recomendación y próximos pasos | Tabla de defectos |

---

## Preparación

**El día anterior**
- [ ] `npm ci` y `npx playwright install chromium` ejecutados.
- [ ] `npm test` completo en verde (además genera `playwright-report`).
- [ ] Badges del README en verde; PR #1, #2 y #3 cerrados sin merge.
- [ ] El último run de `main` muestra el job **Deploy · demo (Render)** en verde.
- [ ] Ensayo cronometrado en voz alta al menos una vez.

**30 minutos antes**
- [ ] Abrir https://qa-final.onrender.com/ para **despertar** el servicio (plan gratuito: tarda ≈ 1 min tras inactividad).
- [ ] Ejecutar una vez `npm run test:unit` y `npm run test:integration` para "calentar".
- [ ] Pestañas abiertas, en el orden de la exposición:
  1. README en GitHub (arquitectura).
  2. `docs/test-strategy.md` §4.2 y §5.
  3. `playwright-report` (`npx playwright show-report`).
  4. `performance/results/stress-report.html` y `breakpoint-report.html`.
  5. *Actions*: run verde de `main` (con el job Deploy).
  6. PR #1, PR #3 y PR #2.
  7. *Settings → Branches* (regla de `main`).
  8. La demo en Render.
- [ ] Terminal en la carpeta del proyecto, letra grande, notificaciones silenciadas.

**Plan B**
- Sin red: capturas de `docs/evidencias/` y resúmenes de `performance/results/`.
- Falla una demo en vivo: mostrar el reporte JUnit del artifact del run verde.
- Render no despierta a tiempo: capturas 10 (job Deploy en verde) y 10c (la app desplegada).
- Las demos locales usan puertos propios y no necesitan el puerto 3000.

---

## 1. Contexto y pregunta (1 min)

**Mostrar:** diagrama de arquitectura del README.

**Decir:** "Reserva360 tiene tres servicios y una dependencia crítica: si Inventory falla o cambia su API, Booking deja de funcionar. Nuestro trabajo no fue desarrollar, sino responder con evidencia una pregunta: **¿esta aplicación se puede liberar?**"

- Tres servicios Node.js: Gateway, Inventory y Booking; Booking llama a Inventory dos veces por reserva.
- Reto: evaluar la calidad en cinco niveles (unitario, integración, contrato, UI y rendimiento) y **automatizar la decisión de entrega**.

**Mensaje clave:** "Diseñamos una estrategia guiada por riesgos y la convertimos en un pipeline que bloquea la entrega cuando la calidad no se cumple".

**Transición:** "Para decidir qué probar, empezamos por lo que podía salir mal".

## 2. Estrategia guiada por riesgos (2 min)

**Mostrar:** Test Strategy §4.2 (tabla RPN) y §4.4 (riesgo residual).

- 9 riesgos de producto evaluados con **FMEA: Probabilidad × Impacto × Detectabilidad**. Cada puntuación se apoya en evidencia del código.
- El riesgo más alto es R-01 (RPN 27): Booking llama a Inventory **sin timeout**. Se confirmó como DEF-02.
- La detectabilidad desempata: una ruptura de contrato o un XSS son invisibles sin pruebas automatizadas.
- Revisión honesta de R-03 (doble reserva): bajó a Media porque Inventory revalida de forma atómica.
- Separación entre riesgos de **producto** y del **proyecto de pruebas**.
- Cada nivel tiene una responsabilidad explícita para no duplicar pruebas (pirámide de §5).

**Mensaje clave:** "Cada prueba existe porque mitiga un riesgo; la trazabilidad completa está en la §11".

**Transición:** "Veamos cómo se probó la colaboración entre servicios, que es donde se concentra el riesgo".

## 3. Unitario, integración y contrato (3 min)

**Mostrar:** la ejecución en vivo y `tests/integration/booking-inventory-failures.test.js` (stub).

```bash
npm run test:unit -- --verbose
npm run test:integration -- --verbose
npm run test:contract
```

- **Unitarias selectivas:** 7 pruebas (10 casos) en < 1 s, solo sobre el cliente HTTP de Booking (R-01, R-02, R-04), con 100 % de cobertura de ese módulo. Señalan la causa exacta de DEF-02 (sin timeout) y DEF-03 (JSON inválido después de bloquear la habitación). Corren en QG-1, antes que todo lo demás.
- **Integración:** 10 pruebas (IT-01 a IT-10) con 40 casos en ≈ 9 s, con servicios reales y un **stub** de Inventory para simular caídas, latencia y respuestas corruptas. Las aserciones verifican **efectos** en ambos servicios, no solo el código HTTP.
- Concurrencia: 5 solicitudes simultáneas → exactamente una 201.
- **Pact:** 6 contratos. El mock del consumidor se verifica contra el proveedor real; por eso no puede quedar desactualizado.
- **Las pruebas también se probaron:** mutaciones intencionales del código. El mutante "ignorar la disponibilidad" solo lo detectó IT-10; las 6 mutaciones del cliente HTTP las detectaron las unitarias; los 4 cambios incompatibles del proveedor los detectó Pact.

**Mensaje clave:** "Los defectos se documentan como pruebas `test.failing`: el pipeline sigue verde, pero el defecto queda registrado y avisará cuando alguien lo corrija".

**Transición:** "Las pruebas de API no ven lo que ve el usuario. Ahí apareció el defecto más grave".

## 4. UI (1,5 min)

**Mostrar:** reporte de Playwright y el test de UI-07.

- 7 pruebas con 12 casos: selectores accesibles (`getByLabel`, `getByRole`), Page Object, sin esperas fijas, datos restablecidos antes de cada prueba.
- **DEF-05 – XSS almacenado (crítico):** un nombre con `<img onerror=…>` ejecuta código en el navegador de **todos** los usuarios que abran el listado.

**Mensaje clave:** "La UI encontró el defecto más grave del proyecto, y ninguna prueba de API lo habría detectado: la API guarda el texto correctamente; el problema está en cómo el navegador lo muestra".

**Transición:** "Funcionalmente sabemos qué falla. La siguiente pregunta es cuánto aguanta".

## 5. Rendimiento (3 min)

**Mostrar:** `performance/results/stress-report.html`, el informe k6 §4–§5 (incluida la §4.6, el smoke del PR #2) y `breakpoint-report.html`.

- Modelo de usuarios 75 % consulta / 25 % reserva; dataset fijo de 1000 habitaciones; métricas y thresholds separados por flujo.
- Smoke, Load, Stress y Spike: **todos los thresholds cumplidos, 0 % errores en más de 130 000 solicitudes**.
- **Hallazgo:** el stress a 60 VUs no degradó el sistema (≈ 50 req/s). En lugar de inflar VUs se diseñó un **breakpoint** con modelo abierto (llegadas por segundo): hasta ≈ 600 req/s sin incumplir, pero el **gateway llegó al 100 % de CPU** mientras Inventory estaba al 40 % y Booking al 0 %.
- La medición por salto confirma que el gateway multiplica por ≈ 5 la latencia, en local y en CI.
- Los thresholds son el Quality Gate: si se incumplen, k6 termina con error y el pipeline se detiene. En el PR #2 las consultas siguieron en 4 ms, pero la reserva subió a ≈ 2 s: **solo los thresholds por flujo detectaron la regresión** (informe §4.6).

**Mensaje clave:** "No escondimos que el stress no encontró el límite: cambiamos el modelo de carga y encontramos el cuello de botella".

**Transición:** "Todo esto no sirve si depende de que alguien se acuerde de ejecutarlo. Por eso lo automatizamos".

## 6. Pipeline, Quality Gates y despliegue (2,5 min)

**Mostrar:** Actions → run verde (grafo y tabla del Quality Gate) → los 3 PR rojos → *Settings → Branches* → PR #2 bloqueado → job Deploy → la demo en Render.

- **Orden por costo:** QG-1 (lint y unitarias, segundos) → integración y contrato en paralelo → UI → smoke de k6. El job **Quality Gate** consolida todo y es el check obligatorio de `main`.
- **Tres bloqueos, tres razones distintas:**
  - PR #1 → integración (Booking acepta 31 noches).
  - PR #3 → contrato (Inventory renombra un campo; la integración muestra el impacto: se rechazan todas las reservas).
  - **PR #2 → todas las pruebas funcionales pasan, pero el smoke bloquea por rendimiento.**
- **Protección de `main`:** PR obligatorio y `Quality Gate` requerido, sin excepción para administradores (captura 08c). En el PR #2 el botón *Merge* queda deshabilitado (captura 07); antes de la regla estaba disponible (captura 07a).
- **Despliegue continuo:** solo después del Quality Gate y solo en `main`, el pipeline despliega en Render. Luego, un smoke contra la URL pública confirma que **corre el mismo commit aprobado**, que responden la interfaz, el gateway, Inventory y Booking, y que los hooks de prueba **no** existen en el ambiente.
- Artifacts en cada ejecución; load nocturno (QG-6); stress, spike y breakpoint bajo demanda.

**Mensaje clave:** "Sin protección de rama, el pipeline solo avisa; con ella, bloquea. Y lo que pasa el gate se despliega y se verifica solo".

**Transición:** "Con toda esta evidencia, podemos responder la pregunta del inicio".

## 7. Conclusiones y recomendación (1 min)

**Mostrar:** Test Strategy §12.5 y la tabla de defectos.

- 30 pruebas automatizadas (69 casos) en verde y 5 defectos reales, todos anticipados por el análisis de riesgos.
- Cada nivel encontró algo que los demás no habrían detectado:
  - unitario → la causa exacta de DEF-02 y DEF-03;
  - integración → timeout e inconsistencia de estado;
  - contrato → rupturas de la API;
  - UI → XSS;
  - rendimiento → cuello de botella del gateway.
- **Recomendación:** no liberar a producción hasta corregir DEF-05, DEF-02 y DEF-03; escalar el gateway y paginar el listado.

**Frase de cierre:** "La respuesta es: hoy **no** se puede liberar. Y el pipeline no dejará pasar ningún cambio que empeore la situación".

---

## Cifras clave (para memorizar)

| Dato | Valor |
|---|---|
| Riesgos de producto | 9 (3 Críticos, 3 Altos, 2 Medios, 1 Bajo) · RPN máximo 27 (R-01) |
| Pruebas automatizadas | 30 pruebas = 7 unitarias + 10 integración + 6 contrato + 7 UI |
| Casos de verificación | 69 = 10 + 40 + 6 + 1 + 12 (el 1 es la verificación del proveedor) |
| Unitarias | < 1 s · 100 % de cobertura del cliente HTTP · 6/6 mutaciones detectadas |
| Defectos | 5: DEF-05 crítico (XSS), DEF-02 y DEF-03 altos, DEF-04 medio, DEF-01 bajo |
| Quality Gates | 6: QG-1 a QG-5 bloqueantes en cada PR; QG-6 (load) es una alerta después de integrar |
| Thresholds del smoke | errores < 1 %, checks > 99 %, p95 consultas < 800 ms, p95 reserva < 1500 ms |
| Load | 27,9 req/s · p95 consultas 22,3 ms · 0 % errores |
| Breakpoint | ≈ 600 req/s pico sin incumplir; gateway al 96–118 % de CPU |
| Costo del gateway | ≈ 5× la latencia de una llamada directa |
| Demo | https://qa-final.onrender.com/ (deploy solo tras el Quality Gate) |

---

## Dónde está cada entregable

Para responder rápido a "¿dónde está…?":

| Entregable | Dónde |
|---|---|
| Test Strategy | `docs/test-strategy.md` (riesgos §4, niveles §5, gates §10, trazabilidad §11, resultados §12) |
| Pruebas unitarias | `tests/unit/` |
| Pruebas de integración | `tests/integration/` |
| Pruebas de contrato | `tests/contract/` y `pacts/` |
| Pruebas UI | `tests/ui/` |
| k6 | `performance/scenarios/`, `performance/results/` e informe en `docs/informe-k6.md` |
| CI/CD | `.github/workflows/ci.yml` y `performance.yml` |
| Evidencias | `docs/evidencias/` y pestaña *Actions* |
| Defectos | `docs/defectos.md` |

---

## Preguntas frecuentes y respuestas

### Estrategia y alcance

**¿Por qué tan pocas pruebas unitarias?**
Porque se aplicaron **solo donde aportan**: lógica aislable que mitiga un riesgo Crítico o Alto. La única pieza que cumple ambas condiciones es el cliente HTTP de Booking (R-01, R-02, R-04): 7 pruebas (10 casos) en menos de 1 s, con 100 % de cobertura del módulo y validadas con 6 mutaciones. El resto del riesgo está en la colaboración entre servicios, así que la base de la estrategia es integración y contrato (distribución *honeycomb*, habitual en microservicios). La validación de datos (R-05, riesgo Medio) se cubre desde la API con 14 casos inválidos y valores límite.

**¿Qué aportan las unitarias que no aporte la integración?**
Precisión y velocidad. IT-08 demuestra que Booking se cuelga si Inventory es lento; UT-06 señala la causa exacta: `fetch` sin `AbortSignal`. IT-06 demuestra que la habitación queda bloqueada; UT-07 muestra por qué: el cliente rechaza un cuerpo no JSON después de que Inventory ya reservó. Además, corren en QG-1 y dan feedback antes que cualquier otra suite.

**¿No son demasiados casos de integración (40)?**
Son **10 pruebas**, una por escenario de riesgo (IT-01 a IT-10). Los 40 casos salen de ejecutar algunas de ellas con varios datos: solo IT-04 aporta 18 (una tabla de 14 entradas inválidas, JSON inválido, los dos valores límite y DEF-04). Es *data-driven testing*: una misma prueba, muchos datos, sin duplicar código. Esos casos no son relleno: allí están 4 de los 5 defectos y el caso que detectó una mutación que ninguna otra prueba vio.

**¿Cuál es la cobertura de código?**
El cliente HTTP tiene 100 % de cobertura con las unitarias. No se fijó un porcentaje global como objetivo: las pruebas de integración ejecutan los servicios como procesos separados, y la métrica que guía la estrategia es la **cobertura de riesgos** (9/9 riesgos de producto con al menos una prueba). Además, la calidad de las pruebas se verificó con mutaciones, que es más exigente que la cobertura de líneas: una línea puede ejecutarse sin que ninguna aserción la verifique.

**¿Modificaron la aplicación? ¿No era solo probarla?**
Solo se hicieron cambios de **testabilidad y observabilidad**, sin alterar la lógica de negocio:
1. Hooks `/__test/*` que existen únicamente con `TEST_MODE=true`; en modo normal responden 404.
2. Extracción del cliente HTTP de Booking a `inventory-client.js`, verificada con la suite de integración completa (40 casos) antes y después.
3. Puerto del gateway configurable.
4. `GET /api/version`, que informa el commit desplegado para verificar el deploy.

Los defectos encontrados **no** se corrigieron, a propósito.

**Si encontraron defectos críticos, ¿por qué no los corrigieron?**
El objetivo era evaluar la calidad y dar una recomendación de entrega, no desarrollar. Cada defecto quedó documentado en `defectos.md` con pasos de reproducción, causa, impacto y propuesta de corrección, y con una prueba ejecutable que avisará cuando se corrija. La decisión documentada es **no liberar** hasta corregir los de severidad crítica y alta.

### Integración y contrato

**¿Por qué `test.failing` en lugar de dejar la prueba en rojo?**
Una prueba roja permanente bloquearía todos los PR por un problema ya conocido y priorizado, y el equipo terminaría ignorando el pipeline. `test.failing` mantiene el gate útil, documenta el defecto de forma ejecutable y **falla cuando alguien lo corrige**, obligando a convertirla en prueba normal. Se verificó que cada una falla por el motivo correcto.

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

**¿Por qué no hicieron pruebas de carga contra Render?**
Porque es un plan gratuito con recursos compartidos y limitados: se mediría la infraestructura de Render, no la aplicación, y además se usaría un servicio compartido de forma abusiva. Las pruebas de carga se ejecutan en un ambiente controlado (local y CI); contra Render solo se ejecuta un smoke funcional.

**¿Por qué el load (QG-6) no bloquea el merge?**
Dura 6 minutos, así que se ejecuta después de integrar en `main` y cada noche. En cada PR se ejecuta el smoke, que sí bloquea. El enunciado recomienda exactamente esa distribución. El load actúa como alerta temprana de degradación.

### Pipeline y despliegue

**¿Por qué el job Quality Gate depende de todos los jobs y no solo del último?**
Porque necesita leer el resultado de **cada uno** para publicar la tabla resumen. Con `if: always()` se ejecuta aunque un job anterior falle o se omita. Además, la rama protegida exige un único check estable (`Quality Gate`), en lugar de una lista que habría que actualizar cada vez que se agrega un job.

**¿Por qué las unitarias van en QG-1 y no en un job propio?**
Tardan menos de un segundo: un job aparte costaría más en arranque (máquina, checkout, `npm ci`) que en ejecución. Al ir junto al lint, el pipeline falla en segundos ante el error más barato de detectar, antes de levantar servicios o navegadores.

**¿Por qué la protección de rama no exige aprobaciones?**
El proyecto lo desarrolla una persona y GitHub no permite aprobar el propio PR; exigir aprobación impediría todo merge. En un equipo real se exigiría al menos una revisión. La regla sí es estricta en lo que importa: PR obligatorio, Quality Gate requerido y sin excepción para administradores.

**¿Cómo saben que el despliegue salió bien?**
Después de ordenar el deploy, el pipeline consulta `GET /api/version` hasta que la URL pública informa **el mismo commit** que aprobó el Quality Gate; así se evita probar por error la versión anterior. Luego verifica la interfaz, el gateway, Inventory, Booking y que los hooks de prueba devuelvan 404. Si algo falla, el workflow queda en rojo.

**¿Por qué Render tiene el Auto-Deploy desactivado?**
Porque con Auto-Deploy Render desplegaría cada commit de `main` por su cuenta, sin esperar al Quality Gate. Desactivado, **solo el pipeline puede ordenar el despliegue**, y solo después de que todos los controles pasaron.

**¿El XSS no queda expuesto en la demo pública?**
Sí, y es una decisión consciente: es un ambiente de demostración con datos en memoria que se borran al reiniciar. Refuerza la recomendación: para un despliegue productivo, DEF-05 es bloqueante.

**¿El merge es manual? ¿Eso es entrega continua?**
El merge es manual por diseño: el pipeline decide si el cambio **puede** entrar (calidad) y una persona decide si **debe** entrar (negocio, momento). Desde el merge en adelante todo es automático: pruebas en `main`, deploy, verificación y load. Con *auto-merge* de GitHub, la integración también se haría sola cuando el gate aprueba.

**¿Cómo garantizan que las pruebas no son inestables?**
- Reset de datos antes de cada prueba; las unitarias no tienen estado.
- Puertos dinámicos o dedicados.
- Ejecución serial donde hay estado compartido.
- Aserciones con espera automática, sin `sleep`.
- En CI, un reintento que marca como *flaky* (no oculta) cualquier prueba UI inestable.

No se observaron variaciones en las ejecuciones realizadas.

### Cierre

**¿Qué harían con más tiempo?**
- Corregir los defectos en una rama y mostrar cómo los `test.failing` se convierten en pruebas normales.
- Una prueba soak para confirmar o descartar el crecimiento de memoria del gateway.
- Publicar los contratos en un Pact Broker con `can-i-deploy` antes de desplegar.
- Ejecutar k6 en una máquina separada y agregar umbrales de regresión relativa.

---

## Consejos para la defensa

- **Responder con evidencia:** una prueba, una captura o una cifra, no generalidades.
- **Reconocer las limitaciones antes de que las señalen:** k6 en la misma máquina, thresholds de laboratorio, plan gratuito de Render. Presentarlas como decisiones conscientes suma puntos.
- **Si no se sabe algo,** decirlo y explicar cómo se averiguaría; es preferible a inventar.
- **Mirar al tribunal, no a la pantalla:** la pantalla muestra la evidencia; el mensaje lo das tú.
- **Volver siempre al hilo conductor:** riesgo → prueba → gate → decisión de entrega.
