# Guion de la presentación técnica – Reserva360

Duración objetivo: **12–15 minutos** de exposición + preguntas. Cada bloque indica qué mostrar y el mensaje clave.

## Preparación previa (antes de presentar)

- [ ] `npm ci` y `npx playwright install chromium` ejecutados; puerto 3000 libre.
- [ ] Pestañas abiertas: repositorio en GitHub, **Actions** (run verde y los 3 PR de demostración), `performance/results/stress-report.html`, `playwright-report` (`npx playwright show-report`).
- [ ] Terminal en la carpeta del proyecto, con letra grande.
- [ ] Plan B: si falla la red o el equipo, usar las capturas de `docs/evidencias/` y los resúmenes de `performance/results/`.

---

## 1. Contexto y objetivo (1 min)

**Mostrar:** diagrama de arquitectura del README.

- Reserva360: tres servicios Node.js (Gateway, Inventory, Booking); Booking depende de Inventory.
- Reto: no desarrollar, sino **evaluar la calidad en cuatro niveles** y automatizar la decisión de entrega.

**Mensaje clave:** "Diseñamos una estrategia guiada por riesgos y la convertimos en un pipeline que bloquea la entrega cuando la calidad no se cumple".

## 2. Análisis de riesgos (2 min)

**Mostrar:** Test Strategy §4.2 (tabla RPN) y §4.4 (riesgo residual).

- 9 riesgos de producto evaluados con **FMEA: Probabilidad × Impacto × Detectabilidad**. Cada puntuación se apoya en evidencia del código.
- La detectabilidad desempata: una ruptura de contrato o un XSS son invisibles sin pruebas automatizadas.
- Revisión honesta de R-03 (doble reserva): bajó a Media porque Inventory revalida de forma atómica.
- Separación entre riesgos de **producto** y del **proyecto de pruebas**.

**Mensaje clave:** "Cada prueba existe porque mitiga un riesgo; la trazabilidad está en la §11".

## 3. Integración y contrato (3 min)

**Mostrar:** `tests/integration/booking-inventory-failures.test.js` (stub) y la ejecución en vivo:

```bash
npm run test:integration -- --verbose
npm run test:contract
```

- 40 pruebas en ≈ 9 s, con servicios reales y un **stub** de Inventory para simular caídas, latencia y respuestas corruptas.
- Las aserciones verifican **efectos** en ambos servicios, no solo el código HTTP.
- Concurrencia: 5 solicitudes simultáneas → exactamente una 201.
- **Pact:** 6 contratos. El mock del consumidor se verifica contra el proveedor real; por eso no puede quedar desactualizado.
- Validación de las pruebas con **mutaciones**: el mutante "ignorar la disponibilidad" solo lo detectó IT-10 (con el stub).

**Mensaje clave:** "Los defectos se documentan como pruebas `test.failing`: el pipeline sigue verde, pero el defecto queda registrado y ejecutable".

## 4. UI (1,5 min)

**Mostrar:** reporte de Playwright y el test de UI-07.

- 12 escenarios, selectores accesibles (`getByLabel`, `getByRole`), Page Object, sin esperas fijas, datos restablecidos antes de cada prueba.
- **DEF-05 – XSS almacenado (crítico):** un nombre con `<img onerror=…>` ejecuta código en el navegador de todos los usuarios.

## 5. Rendimiento (3 min)

**Mostrar:** `performance/results/stress-report.html` y el informe k6 §4–§5.

- Modelo de usuarios 75 % consulta / 25 % reserva; dataset fijo de 1000 habitaciones; métricas separadas por flujo.
- Smoke, Load, Stress y Spike: **todos los thresholds cumplidos, 0 % errores**.
- **Hallazgo:** el stress a 60 VUs no degradó el sistema (≈ 50 req/s). En lugar de inflar VUs se diseñó un **breakpoint** con modelo abierto: hasta ≈ 600 req/s sin incumplir, pero el **gateway llegó al 100 % de CPU** mientras Inventory estaba al 40 % y Booking al 0 %.
- La medición por salto confirma que el gateway multiplica por ≈ 5 la latencia, en local y en CI.

**Mensaje clave:** "No escondimos que el stress no encontró el límite: cambiamos el modelo de carga y encontramos el cuello de botella".

## 6. Pipeline y Quality Gates (2,5 min)

**Mostrar:** Actions → run verde (grafo + tabla del Quality Gate) → los 3 PR rojos.

- Integración y contrato en paralelo; UI espera a ambos; smoke al final; job **Quality Gate** como check obligatorio de `main`.
- Demostración de bloqueo:
  - PR #1 → integración.
  - PR #3 → contrato (y la integración muestra el impacto real: se rechazan todas las reservas).
  - **PR #2 → todas las pruebas funcionales pasan, pero el smoke bloquea por rendimiento.**
- Protección de `main` (captura 08c): PR obligatorio + check `Quality Gate` requerido, sin excepción para administradores. En el PR #2 el botón *Merge* queda deshabilitado (captura 07). Antes de activar la regla el botón estaba disponible (captura 07a): **sin protección de rama, el pipeline solo avisa; con ella, bloquea**.
- Artifacts en cada ejecución; load nocturno; stress/spike bajo demanda.

## 7. Conclusiones (1 min)

**Mostrar:** Test Strategy §12.5.

- 5 defectos reales, todos anticipados por el análisis de riesgos.
- Cada nivel encontró algo que los demás no habrían detectado.
- Recomendación: **no liberar a producción** hasta corregir DEF-05, DEF-02 y DEF-03; escalar el gateway y paginar el listado.

---

## Preguntas frecuentes y respuestas

**¿Por qué no hay pruebas unitarias?**
El enunciado no las exige y la aplicación casi no tiene lógica de dominio aislable: la validación está dentro de los handlers y el riesgo está en la colaboración entre servicios. Se aplicó una distribución tipo *testing trophy* / *honeycomb*, habitual en microservicios: la base son pruebas de integración y contrato rápidas (40 pruebas en ≈ 9 s). La validación se cubre desde la API con 14 casos inválidos y valores límite.

**¿Modificaron la aplicación? ¿No era solo probarla?**
Solo cambios de **testabilidad**, sin alterar la lógica de negocio: (1) hooks `/__test/*` que existen únicamente con `TEST_MODE=true` (en modo normal responden 404), (2) extracción del cliente HTTP de Booking a `inventory-client.js` para Pact, verificada con las 40 pruebas de integración antes y después, y (3) puerto del gateway configurable. Los defectos encontrados **no** se corrigieron, a propósito.

**¿Por qué `test.failing` en lugar de dejar la prueba en rojo?**
Una prueba roja permanente bloquearía todos los PR por un problema ya conocido y priorizado, y el equipo terminaría ignorando el pipeline. `test.failing` mantiene el gate útil, documenta el defecto de forma ejecutable y **falla cuando alguien lo corrige**, obligando a convertirla en prueba normal.

**¿El mock de Pact no tiene el mismo problema que cualquier mock?**
No: lo que se declara en el mock del consumidor se convierte en el contrato, y el proveedor real debe cumplirlo en su propia verificación. Se demostró con 4 cambios incompatibles, todos detectados (incluido un cambio de formato de fecha que una validación superficial habría dejado pasar).

**¿Por qué sembrar 1000 habitaciones y no más?**
El listado no tiene paginación: más habitaciones significan respuestas más grandes. Con un dataset fijo todos los escenarios son comparables. 1000 alcanza para el número de reservas de cada escenario (el contador "dataset agotado" fue 0 en todos).

**¿Por qué la latencia baja cuando sube la carga?**
El smoke tiene pocas muestras en frío (antes de que el JIT de V8 optimice el código); con carga sostenida las conexiones se reutilizan y la CPU mantiene una frecuencia más alta. Además, en CI las latencias absolutas fueron 4–6 veces menores que en el portátil: por eso las latencias absolutas no se comparan entre entornos, pero el costo relativo del gateway (≈ 5×) se mantuvo en ambos.

**¿Por qué el load (QG-6) no bloquea el merge?**
Se ejecuta después de integrar en `main` (y cada noche) porque dura 6 minutos; en cada PR se ejecuta el smoke, que sí bloquea. El enunciado recomienda exactamente esa distribución. El load actúa como alerta temprana de degradación.

**¿Qué harían con más tiempo?**
Corregir los defectos en una rama y mostrar cómo los `test.failing` se convierten en pruebas normales; una prueba soak para confirmar o descartar el crecimiento de memoria del gateway; publicar los contratos en un Pact Broker con `can-i-deploy`; ejecutar k6 en una máquina separada.

**¿Cómo garantizan que las pruebas no son inestables?**
Reset de datos antes de cada prueba, puertos dinámicos o dedicados, ejecución serial donde hay estado compartido, aserciones con espera automática (sin `sleep`) y, en CI, un reintento que marca como *flaky* (no oculta) cualquier prueba UI inestable. No se observaron variaciones en las ejecuciones realizadas.
