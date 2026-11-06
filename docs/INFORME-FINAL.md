# Learnish v2: informe final

La app está terminada y en la rama `main`. Tiene servidor local con base de datos, la identidad visual «El álbum» con animaciones y gamificación, contenido original del B2 First revisado pregunta a pregunta, y todas las funciones que pediste en el cuestionario. La verifican 1.810 tests automáticos, una prueba del lanzador de punta a punta, una revisión visual en el navegador y una revisión doble ciega en tres rondas.

## Cómo empezar

1. Doble clic en **`LEARNISH.bat`**. La primera vez instala y prepara la app; después abre el navegador en `http://127.0.0.1:5317`.
2. Completa la bienvenida: tu nombre, la fecha del examen (o «Aún no lo sé») y el objetivo diario.
3. Opcional: para que Claude corrija tus Writing, ve a **Ajustes → Feedback con IA**, pega tu clave de Anthropic y acepta el envío.

Deja abierta la ventana negra mientras estudias. Para salir, ciérrala: la app se cierra limpia y guarda todo.

## Lo que pediste y en qué quedó

| Lo que pediste | Estado |
|---|---|
| Servidor local (Node + SQLite) que se arranca con doble clic | ✅ Fastify + SQLite, en el puerto 5317 y solo accesible desde tu PC. El `LEARNISH.bat` instala, compila, arranca y abre el navegador. Tus datos van en `data/`. |
| Contenido original estilo Cambridge, ~20 por tipo, y 2 simulacros | ✅ 129 tareas con 513 preguntas en el formato oficial, 2 simulacros completos con sus 4 papers, 14 fichas de gramática con mini-test, 4 guías y 120 tarjetas de vocabulario. |
| Listening con la voz del navegador y Speaking con grabación | ✅ La voz británica se probó de verdad en el navegador. Speaking graba con el micrófono y tiene temporizador por parte y autoevaluación. |
| Writing con rúbrica oficial e IA opcional | ✅ Autoevaluación con los 4 criterios, texto modelo y comentario. Con tu clave, también corrige Claude Opus 5.5, con un tope de 20 correcciones al día. |
| Identidad editorial nueva, animaciones y gamificación | ✅ «El álbum»: cada tarea completada es un cromo numerado. Hay XP, niveles con nombre propio, 25 insignias en láminas de bronce, plata, oro y holográfica, confeti, subida de nivel y rachas. Modos claro y oscuro, adaptada al móvil, y con opción de movimiento reducido. |
| Repaso de errores, flashcards, plan diario y teoría ampliada | ✅ Repaso con cajas de Leitner. «Qué toca hoy» se genera con tus puntos débiles y los días que faltan para el examen. |
| Ajustes y perfil, buscador y logros | ✅ El buscador se abre con Ctrl+K y busca en teoría, ejercicios y vocabulario. La página de logros reúne el álbum, las insignias y los niveles. |
| Solo cuenta el primer intento | ✅ La regla se aplica en la base de datos. Repetir da XP como repaso, pero no cambia tus estadísticas. |
| Git, tests, agentes en paralelo y commits sin atribución | ✅ Todos los commits son convencionales y ninguno lleva Co-Authored-By. |
| Limpieza | ✅ Borré el `package-lock.json` de la raíz. `app/` y la sección Pruebas siguen como estaban. |

## Cómo se verificó

| Verificación | Resultado |
|---|---|
| Tests del servidor (dominio, servicios, API, base de datos, contenido, lanzador) | 1.226 en verde |
| Tests del cliente (componentes, lógica, celebraciones, reproductores) | 569 en verde |
| E2E con Playwright y Edge contra el servidor real | 15/15 |
| Lint y validación estricta del contenido | 0 errores |
| `LEARNISH.bat` de punta a punta | Instala, compila, arranca en unos 3 s y sirve la app |
| Revisión visual en el navegador, en claro y oscuro | Bienvenida, armazón, Ctrl+K, Ajustes, Inicio, Logros, práctica con XP e insignias en vivo, Listening con la voz sonando y simulacros |
| Revisión de contenido | 6 revisores resolvieron cada pregunta sin mirar la clave. Encontraron 2 claves mal planteadas y muchas respuestas válidas que faltaban; todo está corregido y re-revisado. El registro de revisión está en `content/review-ledger.json`. |
| Revisión doble ciega del código (Judgment Day) | **Aprobado.** Dos jueces independientes revisaron todo el código en tres rondas. En la ronda 1 hubo 6 problemas confirmados por ambos y 8 encontrados por uno solo; se corrigieron los 14 con tests de regresión. En la ronda 2 quedó 1 confirmado (la pantalla de «Reanudar» descontaba tiempo tras recargar), que también se corrigió. En la ronda 3 no quedó ningún problema crítico ni real confirmado por ambos. |

## Decisiones que tomé por mi cuenta

| Tema | Decisión y motivo |
|---|---|
| Modelos de los agentes | Usé Sonnet, como dice tu configuración, aunque el arquitecto recomendaba Opus para el contenido. Para compensar, el contenido pasó por dos rondas de revisión. |
| Motor de SQLite | La versión de `better-sqlite3` que eligió el arquitecto no trae binarios para Windows y necesita las herramientas de compilación de Visual Studio. Se usa el SQLite que trae Node 24, que era el plan de respaldo previsto; tiene búsqueda de texto completo (FTS5). |
| La Parte 1 cuenta para Reading | Según la tabla oficial de Cambridge, Reading son las Partes 1, 5, 6 y 7 (42 puntos) y Use of English las Partes 2 a 4 (28 puntos). Por eso los 5 componentes de la nota siguen ese reparto. |
| Fecha del examen | Ya no está fija en el código, porque la del 19/09/2026 ya pasó. Se elige en la bienvenida o en Ajustes. |
| Cronómetro del simulacro | Si recargas o cierras la página, el paper queda en pausa y no te descuenta el tiempo que estuviste fuera. En modo examen no puedes pausarlo a mano. |
| Tu progreso de la v1 | Se importan los días de estudio, la fecha y el borrador. Las estadísticas antiguas no, porque eran inflables y usaban 4 destrezas en vez de 5. |

## Desviaciones honestas

- **TDD:** el dominio (XP, niveles, rachas, Leitner, puntuación) se hizo con TDD estricto. En partes del validador de contenido, de los servicios y del cliente, los agentes escribieron el test a la vez que el código, en vez de verlo fallar primero. En la segunda iteración de arreglos sí se vio fallar cada test antes de arreglar.
- **Contenido:** la última tanda de retoques menores la comprobé yo por muestreo, sin una re-revisión completa.
- **Carpetas residuales:** `project/` quedó en disco solo con `node_modules` y `dist` antiguos (ya no se usa), y `app/` sigue intacta como pediste. Puedes borrar las dos a mano cuando quieras.

## Limitaciones conocidas

| Tema | Detalle |
|---|---|
| Clave de Anthropic | Se guarda en texto plano en `data/learnish.db` y en sus copias de seguridad de `data/backups`. Nunca viaja al navegador, pero no compartas ni sincronices la carpeta `data/`. |
| Pruebas con hardware real | El micrófono se probó con simulaciones. La corrección con IA se probó con tests, sin una clave real porque tiene coste. Conviene que hagas una prueba manual de ambas. |
| Copias de seguridad | La copia diaria se hace al arrancar la app, no a medianoche. |
| Límite de tiempo del simulacro | Lo controla la app en el navegador; el servidor no lo impone. Para una app personal es suficiente. |
| Pausa en un simulacro en modo práctica | Al reanudar el Listening, el cursor vuelve a la pregunta 1. Las respuestas se conservan. Lo detectó un solo juez en la ronda 3 y es de bajo impacto. |
| El mismo simulacro en dos pestañas | En modo examen, si abres el mismo simulacro en dos pestañas, la primera puede quedarse en «Paper en pausa» y no te deja reanudar hasta que la recargas. No es un uso normal, pero conviene saberlo. |
| Detalles menores | Hay algunos casos teóricos que no se pueden alcanzar desde la interfaz, como repasar una tarjeta varias veces por la API o validar el formato real del audio subido. Están documentados en la revisión. |

## Próximos pasos sugeridos

1. Haz una sesión de Speaking con tu micrófono y una corrección de Writing con tu clave.
2. Elige la fecha de tu examen para que el plan diario se ajuste.
3. Si quieres, borra a mano `project/` y `app/`.
4. Para ampliar el contenido, añade JSON en `content/` y valida con `npm run validate:content -- --strict`.

## Documentos de referencia

| Documento | Para qué |
|---|---|
| `README.md` | Arranque y comandos |
| `docs/auditoria/AUDITORIA.md` | Auditoría de la v1 y datos oficiales del examen |
| `docs/plan/ARCHITECTURE.md` | Arquitectura, base de datos, reglas y API |
| `docs/plan/DESIGN.md`, `docs/plan/design-preview.html` | Sistema visual y de animación |
| `docs/plan/WORKPLAN.md` | Reparto del trabajo entre agentes |
