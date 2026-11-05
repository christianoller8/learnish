# LEARNISH v2 — Plan de trabajo

Reparto de la construcción de LEARNISH v2 entre **8 agentes escritores** en worktrees aislados, más agentes de solo lectura que revisan. Cada brief se puede ejecutar sin memoria previa: el agente lee `docs/plan/ARCHITECTURE.md` (sobre todo su §13, que son las normas comunes), `docs/plan/DESIGN.md` y **su propia sección** de este documento. El orquestador integra, valida y reparte los arreglos.

## Ruta rápida para el orquestador

1. Lanza a la vez **BE (fase 0)**, **C1**, **C2** y **C3**.
2. Cuando BE fase 0 termine y pase su aceptación, intégralo en `main` y lanza **DB**, **BE (fase 1)** y **FE-FOUNDATION**.
3. Cuando DB, BE fase 1 y FE-FOUNDATION estén integrados, lanza **FE-LEARN** y **FE-STUDY**.
4. Según termine cada agente de contenido, intégralo y pasa **CONTENT-REVIEW** (solo lectura) sobre su lote; los arreglos los hace el mismo agente de contenido.
5. Integración final (§13) y revisión doble ciega (§14).

```text
Fase 0   BE-0 ──► merge ─┐
         C1 ──────────────┼───────────────────────────► merge ► REVIEW(C1) ► arreglos C1
         C2 ──────────────┼───────────────────────────► merge ► REVIEW(C2) ► arreglos C2
         C3 ──────────────┼───────────────────────────► merge ► REVIEW(C3) ► arreglos C3
Ola A                     ├─ DB ─────► merge ─┐
                          ├─ BE-1 ───► merge ─┼─┐
                          └─ FE-F ───► merge ─┘ │
Ola B                                           ├─ FE-LEARN ─► merge ─┐
                                                └─ FE-STUDY ─► merge ─┤
Ola C   integración final: contenido estricto, tests, build, E2E, prueba del .bat ◄─┘
Ola D   revisión doble ciega ► arreglos por dueño ► informe final
```

| Id | Rol | Fase u ola | Depende de | Rama |
|---|---|---|---|---|
| BE (fase 0) | Monorepo, dependencias, contratos de contenido, normalización, puertos | 0 | — | `agent/be` |
| C1 | Contenido: Use of English 1–4, gramática, mini-tests, vocabulario | 0 → A | BE-0 para validar | `agent/c1` |
| C2 | Contenido: Reading 5–7 y Writing | 0 → A | BE-0 para validar | `agent/c2` |
| C3 | Contenido: Listening, Speaking y composición de simulacros | 0 → A | BE-0 para validar | `agent/c3` |
| DB | SQLite, migraciones, repositorios, carga de contenido y búsqueda, almacenamiento, cliente de Claude | A | BE-0 | `agent/db` |
| BE (fase 1) | Dominio, servicios, HTTP, seguridad, puente de migración, lanzador | A | BE-0 | `agent/be` |
| FE-FOUNDATION (FE-F) | Sistema de diseño, armazón, router, cliente de API, celebraciones, ajustes, migración, búsqueda | A | BE-0 | `agent/fe-foundation` |
| FE-LEARN | Práctica, Listening, Writing, Speaking, simulacros | B | FE-F, BE-1, DB | `agent/fe-learn` |
| FE-STUDY | Inicio, plan, progreso, repaso, vocabulario, teoría, logros | B | FE-F, BE-1, DB | `agent/fe-study` |
| CONTENT-REVIEW | Revisión de claves y formato (**solo lectura**) | C | lote de contenido integrado | — |
| Jueces A y B | Revisión doble ciega (**solo lectura**) | D | todo integrado | — |

BE fase 0 y BE fase 1 son el **mismo agente** (mismo dueño): el orquestador lo continúa con `SendMessage` o lo relanza con este brief. Los jueces y el revisor no escriben ficheros; por eso el total de escritores es 8.

---

## 1. Mapa de propiedad de ficheros

Nadie escribe fuera de sus rutas. Los ficheros generados o compartidos tienen un único dueño.

| Ruta | Dueño |
|---|---|
| `package.json`, `package-lock.json`, `.npmrc`, `.editorconfig`, `.gitattributes`, `eslint.config.js`, `.gitignore` | BE-0; después, **solo el orquestador** |
| `client/package.json`, `server/package.json` | BE-0; después, solo el orquestador |
| `server/vitest.config.js` | BE (fases 0 y 1) |
| `git mv project client` (el movimiento) | BE-0; después `client/` es de FE-F salvo `client/package.json` |
| `server/src/types.js`, `server/src/ports/**` | BE (fase 0; en fase 1 solo puede ampliar comentarios, nunca firmas) |
| `server/src/domain/**`, `server/src/services/**`, `server/src/http/**`, `server/src/legacy-bridge/**`, `server/src/main.js`, `server/src/config.js` | BE (`domain/text.js` lo crea la fase 0) |
| `server/src/content-schema/**`, `server/scripts/validate-content.js`, `server/test/content/**`, `server/test/fixtures/**` | BE |
| `server/test/domain/**`, `server/test/services/**`, `server/test/http/**`, `server/test/fakes/**`, `server/test/legacy/**`, `server/test/launcher/**` | BE |
| `scripts/launch.mjs`, `LEARNISH.bat` | BE |
| `server/src/adapters/**`, `server/test/contracts/**`, `server/test/adapters/**` | DB |
| `content/tasks/rue/rue-p1-*`, `rue-p2-*`, `rue-p3-*`, `rue-p4-*`, `content/tasks/rue/mock1-rue-p1…p4`, `mock2-rue-p1…p4`, `content/tasks/minitest/**`, `content/theory/grammar-*`, `content/theory/guide-reading-use-of-english.json`, `content/vocab/**` | C1 |
| `content/tasks/rue/rue-p5-*`, `rue-p6-*`, `rue-p7-*`, `content/tasks/rue/mock1-rue-p5…p7`, `mock2-rue-p5…p7`, `content/tasks/writing/**`, `content/theory/guide-writing.json` | C2 |
| `content/tasks/listening/**`, `content/tasks/speaking/**`, `content/theory/guide-listening.json`, `content/theory/guide-speaking.json`, `content/exams/**` | C3 |
| `client/index.html`, `client/vite.config.js`, `client/public/**`, `client/test/**`, `client/README.md`, `client/src/main.jsx`, `client/src/app/**`, `client/src/design/**`, `client/src/lib/**`, `client/src/features/{settings,sandbox,migration,search}/**`, `playwright.config.js`, `e2e/support/**`, `e2e/foundation.spec.js` | FE-F (borra además los ficheros antiguos de `client/src`) |
| `client/src/features/{practice,listening,writing,speaking,exams}/**`, `e2e/learn.spec.js` | FE-LEARN |
| `client/src/features/{dashboard,plan,progress,review,flashcards,theory,achievements}/**`, `e2e/study.spec.js` | FE-STUDY |
| `.claude/launch.json`, `content/review-ledger.json`, merges, cambios de dependencias tras la fase 0 | Orquestador |
| `docs/**` | Nadie (lectura) |
| `app/**`, `project/node_modules/**` | Nadie: **no tocar ni borrar** |

En la ola B, `client/src/app`, `client/src/design` y `client/src/lib` quedan congelados (ARCHITECTURE §8.2).

---

## 2. Cómo lanzar a cada agente

Plantilla de prompt (el orquestador sustituye `<ID>`, la rama y las skills):

```text
Eres el agente <ID> de LEARNISH v2 (repo C:\Users\chris\Desktop\PROYECTOS\MAIN\LEARNISH, rama agent/<id>,
worktree aislado). Lee completos, en este orden:
  1. docs/plan/ARCHITECTURE.md — obligatorio §0 y §13; después las secciones que cita tu brief.
  2. docs/plan/DESIGN.md (y docs/plan/design-preview.html si tu brief lo pide).
  3. docs/plan/WORKPLAN.md — solo la sección "<ID>".
Antes de empezar: git merge main. Escribe solo en tus rutas. Commits convencionales, sin Co-Authored-By
ni atribución de IA. Termina con el informe de ARCHITECTURE §13.9.
Si haces descubrimientos importantes, guárdalos en engram (mem_save, project "learnish") si la herramienta existe.
## Skills to load before work
<rutas de SKILL.md según la tabla de abajo>
```

| Agente | Skills (rutas del registro) |
|---|---|
| Todos los escritores | `C:\Users\chris\.claude\skills\work-unit-commits\SKILL.md` |
| DB | + skill `claude-api` (con la herramienta Skill) antes de escribir `adapters/anthropic` |
| FE-F, FE-LEARN, FE-STUDY | + `C:\Users\chris\.claude\skills\playwright\SKILL.md` |
| C1, C2, C3 | + `C:\Users\chris\.claude\skills\humanizer\SKILL.md` (opcional, para que las explicaciones suenen naturales) |
| Ola D | `C:\Users\chris\.claude\skills\judgment-day\SKILL.md` |

Modelo: el que marque la tabla del orquestador (por defecto `sonnet`). Si está disponible, conviene `opus` para C1–C3, CONTENT-REVIEW y los jueces: la exactitud de las claves y la originalidad del contenido son el mayor riesgo del proyecto.

---

## 3. BE — fase 0: monorepo y contratos

**Objetivo.** Dejar en `main` el monorepo con todas las dependencias instaladas, el lint, el contrato del contenido (esquemas, validador, proyección y fixtures), la normalización de respuestas v2, los typedefs y los puertos, para que el resto de agentes trabaje en paralelo sin tocar ficheros compartidos.

**Escribe.** `git mv project client`; `package.json`, `package-lock.json`, `.npmrc`, `.editorconfig`, `.gitattributes`, `eslint.config.js`, `.gitignore` (raíz); `client/package.json`; `server/package.json`; `server/vitest.config.js`; `server/src/types.js`; `server/src/ports/**`; `server/src/domain/text.js`; `server/src/content-schema/**`; `server/scripts/validate-content.js`; `server/test/domain/text.test.js`; `server/test/content/**`; `server/test/fixtures/**`.

**Lee.** ARCHITECTURE §1, §2, §3.2, §3.3, §4.3, §5 (entera), §6.2, §10, §13. DESIGN.md (fuentes, iconos y librerías de animación). `client/src/utils/answers.js` (tras el movimiento) para portar `normalize`.

**Dependencias.** Ninguna. Corre en paralelo con C1, C2 y C3.

**Tareas.**
1. `git mv project client`. No toques `project/node_modules/` (queda en disco, ignorada).
2. Raíz: `package.json` exacto de ARCHITECTURE §1.1 con las devDependencies de §2.1; `.npmrc` con `save-exact=true`; `.editorconfig` (UTF-8, LF, 2 espacios; `*.bat` con CRLF); `.gitattributes` con `*.bat text eol=crlf`; `.gitignore`: conserva lo que hay y añade `data/`, `coverage/`, `test-results/`, `playwright-report/`.
3. `client/package.json`: nombre `learnish-client`, scripts de §1.1, dependencias de §2.3 aplicando la regla de alineación con DESIGN.md. **Mantén `vite-plugin-singlefile@2.3.4` en devDependencies**: el `vite.config.js` antiguo lo importa y lo retira FE-F (el orquestador desinstala el paquete al integrar FE-F).
4. `server/package.json`: nombre `learnish-server`, `"type": "module"`, scripts de §1.1, dependencias de §2.2 con `better-sqlite3` en `optionalDependencies`.
5. `npm install` en la raíz. Comprueba `npm ls vite` (una sola versión) y si `better-sqlite3` carga: `node -e "import('better-sqlite3').then(()=>console.log('better-sqlite3 ok')).catch(e=>console.log('fallback node:sqlite:', e.message))"`. Anota el resultado en el informe.
6. `eslint.config.js` (flat config): `@eslint/js` recomendado; `globals.node` en `server/**`, `scripts/**`, `e2e/**` y los ficheros de configuración de la raíz (`*.config.js`); `globals.browser` + `react-hooks` + `jsx-a11y` (recomendados) en `client/**` (salvo `client/vite.config.js`, que es Node); JSX activado en `client/**`; `no-unused-vars` con `varsIgnorePattern: '^[A-Z_]'` en el cliente. `ignores`: `app/**`, `project/**`, `docs/**`, `**/dist/**`, `coverage/**`, `test-results/**`, `playwright-report/**`, `client/src/App.jsx`, `client/src/views/**`, `client/src/components/**`, `client/src/utils/**`, `client/src/data/**` (código antiguo que borrará FE-F).
7. `server/vitest.config.js`: entorno `node`, `include: ['test/**/*.test.js']`, cobertura v8 sobre `src/**` con los umbrales de §10.3 por patrón. Si Vitest falla por un patrón que aún no tiene ficheros (`src/services/**`), deja ese umbral comentado con una nota para la fase 1.
8. **TDD** `server/src/domain/text.js`: `normalize`, `variants`, `isTextMatch`, `countWords`, `kwtWordCount`, `hasKeyword` según §6.2, empezando por los casos de la auditoría (CON-02, COR-15): `"There's no need"`, `six` = `6`, `canceled` = `cancelled`, `café` = `cafe`, `she's` = `she is`/`she has`, `I'd` = `I would`/`I had`, `well-known` = `well known`, contracciones de la app actual.
9. `server/src/content-schema/schemas/`: un JSON Schema draft-07 por tipo (`rue.p1` … `speaking.p4`, `drill`) más `theory`, `vocab-deck` y `exam`, exactamente con los campos de §5. `additionalProperties: false` en todos los objetos.
10. **TDD** `server/src/content-schema/validate.js`: `validateContent(files, { mode: 'default' | 'partial' | 'strict' })` con todas las comprobaciones de §5.17 (errores y avisos) y el aviso del registro de revisión.
11. **TDD** `server/src/content-schema/project.js`: `projectContent(validFiles)` → `ContentBundle` según §5.18 (claves fuera de `publicPayload`, `QuestionRecord` con componente, puntos, formato, `reviewMode` y `context`; documentos de búsqueda de §4.3; `sortOrder`).
12. `server/scripts/validate-content.js`: flags `--partial`, `--strict` y `--dir <ruta>` (por defecto `content/`; si la carpeta no existe, se trata como vacía con un aviso). Imprime la tabla de recuentos por tipo y pool, errores y avisos; sale con 1 si hay errores.
13. `server/test/fixtures/content/`: contenido mínimo válido (al menos una tarea por tipo; `mock-1` completo con sus 19 tareas `mock1-*`; `grammar-conditionals` con `mt-conditionals`; `guide-writing`; mazo `phrasal-verbs` de 5 tarjetas). Textos cortos y en inglés correcto, aunque no tengan la longitud real (la longitud solo da avisos).
14. `server/test/content/`: `validator.test.js` (ficheros válidos e inválidos, un caso por regla), `project.test.js` y `content-dir.test.js` (valida `content/` con el modo de la variable `CONTENT_VALIDATION_MODE`, por defecto `default`; pasa si la carpeta está vacía).
15. `server/src/types.js` con los typedefs de §3.3 y `server/src/ports/*.js` con la documentación JSDoc de §3.2. `server/src/ports/index.js` exporta `PORT_METHODS` (`{ attempts: ['createSession', ...], ... }`) para que DB y los dobles de BE comprueben su forma.

**Aceptación** (en Git Bash, desde la raíz del worktree):

```bash
npm install
npm ls vite                                    # una sola versión (8.3.6)
npm run lint                                   # 0 errores
npm run test:server                            # todo en verde
npm run coverage -w server                     # umbrales de domain/** y content-schema/** cumplidos
npm run validate:content                       # 0 errores (sin contenido aún: resumen vacío)
node server/scripts/validate-content.js --dir server/test/fixtures/content   # 0 errores
npm run test:client                            # pasa (todavía sin tests)
git diff --name-only main...HEAD               # solo rutas propias (y los renombres project/ → client/)
```

**Commits.**
1. `chore(repo): move project to client and set up npm workspaces`
2. `chore(repo): add eslint flat config and editor settings`
3. `feat(server): add tolerant answer normalization v2`
4. `feat(server): add content json schemas and validator cli`
5. `feat(server): add content projection and minimal fixtures`
6. `docs(server): document ports and shared typedefs`

---

## 4. C1 — Use of English, gramática y vocabulario

**Objetivo.** Escribir el contenido original de Use of English (Partes 1–4), las 14 fichas de gramática con sus mini-tests, la guía de Reading & Use of English, los 3 mazos de vocabulario y las Partes 1–4 de los dos simulacros.

**Escribe.** `content/tasks/rue/rue-p1-001…003.json`, `rue-p2-001…003.json`, `rue-p3-001…003.json`, `rue-p4-001…004.json`; `content/tasks/rue/mock1-rue-p1…p4.json` y `mock2-rue-p1…p4.json`; `content/tasks/minitest/mt-*.json` (14); `content/theory/grammar-*.json` (14); `content/theory/guide-reading-use-of-english.json`; `content/vocab/collocations.json`, `phrasal-verbs.json`, `word-formation.json`.

**Lee.** ARCHITECTURE §5 (entera), §6.2 (normalización: qué variantes ya cubre sola), §6.3, §13. Auditoría §3.4 y §6 (CON-01 a CON-05). `docs/Guía Examen Cambridge B2 First.pdf` solo como referencia de formato (para leerlo: `pdftotext -layout "docs/Guía Examen Cambridge B2 First.pdf" -` en Git Bash). **No copies nada** de los PDFs ni de material publicado.

**Dependencias.** Empieza ya (fase 0). Para validar necesitas el validador de BE-0: cuando termines un lote, `git merge main` y `npm install`; si `server/scripts/validate-content.js` aún no existe en `main`, sigue escribiendo y vuelve a comprobarlo más tarde.

**Tareas.**
1. Planifica temas variados (sin repetir tema entre textos) y anota qué estructuras evalúa cada ítem.
2. Partes 1–3 de práctica (9 textos): 150–250 palabras, 8 huecos, texto continuo. Parte 1 léxica (colocaciones, phrasal verbs, expresiones fijas, conectores, matices; como mucho 2 huecos gramaticales). Parte 2 con palabras gramaticales e inequívocas. Parte 3 con raíces que cambian de forma (≥ 2 prefijos, ≥ 1 cambio interno o plural).
3. Parte 4 de práctica: 4 sets × 6 ítems con estructuras típicas de B2 (pasiva, estilo indirecto, condicionales, wish, comparativos, modales, phrasal verbs, conectores, `used to`, causativa). Cada respuesta de 2–5 palabras con la clave sin cambiar; lista **todas** las variantes correctas y define `chunks` para la nota parcial.
4. 14 fichas `grammar-*` (ids de §5.16): secciones con explicación en español, tablas, ejemplos EN/ES, ≥ 3 errores típicos, consejos de examen y `miniTestTaskId`. Cada mini-test `mt-*`: 8 preguntas `drill` de formatos mezclados.
5. `guide-reading-use-of-english`: las 7 partes con número de preguntas, puntos, qué evalúa cada una y estrategia de tiempo (75 minutos).
6. 3 mazos × 40 tarjetas (`col-001…040`, `pv-001…040`, `wf-001…040`) con ejemplo y traducción; en `word-formation`, `family`.
7. Simulacros: `mock1-rue-p1…p4` y `mock2-rue-p1…p4` con temas distintos de la práctica.
8. Autorrevisión de cada ítem antes de validar: resuélvelo sin mirar la clave, comprueba que en elección múltiple solo una opción es correcta, que no falta ninguna variante razonable y que todo está en inglés británico de nivel B2.
9. Valida y corrige hasta 0 errores; revisa los avisos.

**Aceptación:**

```bash
git merge main && npm install
npm run validate:content -- --partial          # 0 errores; la tabla muestra mis volúmenes de §5.16
CONTENT_VALIDATION_MODE=partial npm run test:server -- test/content
git diff --name-only main...HEAD               # solo mis rutas
```

Volúmenes exigidos: `rue.p1` 3, `rue.p2` 3, `rue.p3` 3, `rue.p4` 4 (práctica); 8 tareas de simulacro; 14 `drill`; 14 `grammar` + 1 `guide`; 3 mazos de 40.

**Commits** (un lote validado por commit):
1. `feat(content): add use of english part 1 to 3 practice texts`
2. `feat(content): add key word transformation practice sets`
3. `feat(content): add grammar sheets and mini-tests (1/2)`
4. `feat(content): add grammar sheets and mini-tests (2/2)`
5. `feat(content): add reading and use of english guide`
6. `feat(content): add vocabulary decks`
7. `feat(content): add use of english parts for both mock exams`

---

## 5. C2 — Reading 5–7 y Writing

**Objetivo.** Escribir el contenido original de Reading (Partes 5–7), las 20 tareas de Writing con modelo y comentario, la guía de Writing y las Partes 5–7 y el Writing de los dos simulacros.

**Escribe.** `content/tasks/rue/rue-p5-001…003.json`, `rue-p6-001…003.json`, `rue-p7-001…002.json`; `content/tasks/rue/mock1-rue-p5…p7.json` y `mock2-rue-p5…p7.json`; `content/tasks/writing/writing-p1-001…006.json`, `writing-p2-001…014.json`, `mock1-writing-p1.json`, `mock1-writing-p2a…p2c.json`, `mock2-writing-p1.json`, `mock2-writing-p2a…p2c.json`; `content/theory/guide-writing.json`.

**Lee.** ARCHITECTURE §5 (entera), §6.2, §6.11 (cómo se usará el modelo y los criterios), §13. Auditoría §3.4 y §6 (CON-04, CON-05). PDF de la guía solo como formato. **No copies nada.**

**Dependencias.** Como C1.

**Tareas.**
1. Parte 5: 3 textos de 550–750 palabras (tipos distintos: artículo, extracto de novela, blog) con 6 preguntas de 4 opciones (detalle, actitud, propósito, referencia, inferencia). `evidence` literal para cada pregunta.
2. Parte 6: 3 textos de 500–700 palabras con 6 frases quitadas y 7 candidatas (una de distractor plausible); las pistas de cohesión (pronombres, conectores, referencias) deben decidir cada hueco.
3. Parte 7: 2 tareas de 4–6 secciones (550–750 palabras en total) con 10 afirmaciones parafraseadas; toda sección se usa.
4. Writing Parte 1: 6 essays (pregunta, 2 notas, contexto de clase) con modelo de 140–190 palabras que trata las dos notas y una idea propia; `commentaryEs` señala la idea propia y por qué el modelo puntúa así.
5. Writing Parte 2: 14 tareas con la distribución de §5.16 (article 4, email 2, letter 2, report 3, review 3), cada una con lector, registro, modelo, `usefulLanguage` y `checklistEs`. **No hay relatos.**
6. `guide-writing`: los 4 criterios oficiales explicados, estructura de cada género (essay, article, email/letter, report, review), registro, conectores y lista de comprobación.
7. Simulacros: `mockN-rue-p5…p7` y el Writing de cada simulacro con los géneros fijos de §5.16.
8. Autorrevisión: resuelve cada pregunta sin la clave, verifica que solo una opción es defendible, cuenta las palabras de cada modelo con la misma regla que `countWords` (palabras separadas por espacios).
9. Valida y corrige hasta 0 errores.

**Aceptación:**

```bash
git merge main && npm install
npm run validate:content -- --partial          # 0 errores; volúmenes de §5.16 para mis tipos
CONTENT_VALIDATION_MODE=partial npm run test:server -- test/content
git diff --name-only main...HEAD
```

Volúmenes exigidos: `rue.p5` 3, `rue.p6` 3, `rue.p7` 2, `writing.p1` 6, `writing.p2` 14 (práctica); 6 tareas de Reading y 8 de Writing de simulacro; 1 `guide`.

**Commits:**
1. `feat(content): add reading part 5 practice texts`
2. `feat(content): add reading part 6 gapped texts`
3. `feat(content): add reading part 7 multiple matching tasks`
4. `feat(content): add writing part 1 essays with model answers`
5. `feat(content): add writing part 2 tasks with model answers`
6. `feat(content): add writing guide`
7. `feat(content): add reading and writing parts for both mock exams`

---

## 6. C3 — Listening, Speaking y composición de simulacros

**Objetivo.** Escribir el contenido original de Listening (guiones para TTS y preguntas) y Speaking (las cuatro partes, con escenas descritas en lugar de fotos), sus guías, el Listening y el Speaking de los dos simulacros y los ficheros que componen cada simulacro.

**Escribe.** `content/tasks/listening/**` (práctica `listening-p1-001…003`, `listening-p2-001…002`, `listening-p3-001…004`, `listening-p4-001…003` y `mockN-listening-p1…p4`); `content/tasks/speaking/**` (práctica `speaking-p1-001…004`, `speaking-p2-001…008`, `speaking-p3-001…006`, `speaking-p4-001…006` y `mockN-speaking-p1…p4`); `content/theory/guide-listening.json`; `content/theory/guide-speaking.json`; `content/exams/mock-1.json`, `content/exams/mock-2.json`.

**Lee.** ARCHITECTURE §5 (entera, sobre todo §5.11, §5.12 y §5.16), §8.13 (tiempos de Speaking y reglas de Listening), §8.14 (cómo se sintetiza la voz), §13. **No copies nada** de los PDFs ni de material publicado.

**Dependencias.** Como C1. Los simulacros referencian tareas de C1 y C2: valida siempre con `--partial` hasta la integración.

**Tareas.**
1. Listening Parte 1: 3 sets × 8 extractos de 80–150 palabras (1–2 hablantes) con frase de situación y 3 opciones; los distractores se mencionan en el audio pero no responden la pregunta (estilo Cambridge).
2. Parte 2: 2 monólogos de 450–650 palabras con 10 huecos de 1–3 palabras que aparecen literales en el guion; acepta variantes de ortografía.
3. Parte 3: 4 sets de 5 hablantes (90–140 palabras cada uno) sobre un tema común, 8 opciones y 3 sobrantes.
4. Parte 4: 3 entrevistas de 550–750 palabras con 7 preguntas de 3 opciones.
5. Escribe para la TTS: turnos con `speaker` y `voice` (alterna voz femenina y masculina para distinguir hablantes), frases completas, sin símbolos, muletillas naturales con moderación.
6. Speaking: P1 4 sets × 6 preguntas por tema; P2 8 tareas con 2 escenas cada una (pie, descripción visual de 30–70 palabras, 2–5 `keywords` de la lista cerrada), pregunta de la tarjeta y `followUp`; P3 6 tareas con pregunta central, 5 ideas y pregunta de decisión (y `partnerLines` opcionales); P4 6 sets de 4–6 preguntas ligados a la P3 del mismo número.
7. `guide-listening` (las 4 partes, qué evalúa cada una, que todo suena dos veces, estrategias) y `guide-speaking` (las 4 partes con sus tiempos, los 4 criterios + Global Achievement, lenguaje útil para comparar, especular y negociar).
8. Simulacros: `mockN-listening-p1…p4`, `mockN-speaking-p1…p4` y `content/exams/mock-1.json`/`mock-2.json` exactamente con los ids de §5.16.
9. Autorrevisión: resuelve cada pregunta escuchando mentalmente el guion; comprueba que la respuesta de la Parte 2 está literal; que en la Parte 3 las respuestas son distintas; tiempos de lectura razonables (≈ 150 palabras por minuto).
10. Valida y corrige hasta 0 errores.

**Aceptación:**

```bash
git merge main && npm install
npm run validate:content -- --partial          # 0 errores; volúmenes de §5.16 para mis tipos
CONTENT_VALIDATION_MODE=partial npm run test:server -- test/content
git diff --name-only main...HEAD
```

Volúmenes exigidos: `listening.p1` 3, `p2` 2, `p3` 4, `p4` 3; `speaking.p1` 4, `p2` 8, `p3` 6, `p4` 6 (práctica); 16 tareas de simulacro; 2 `guide`; 2 simulacros.

**Commits:**
1. `feat(content): add listening part 1 and 2 practice scripts`
2. `feat(content): add listening part 3 and 4 practice scripts`
3. `feat(content): add speaking practice tasks for parts 1 to 4`
4. `feat(content): add listening and speaking guides`
5. `feat(content): add listening and speaking parts for both mock exams`
6. `feat(content): compose mock exams 1 and 2`

---

## 7. DB — persistencia y adaptadores de salida

**Objetivo.** Implementar todos los puertos de salida: SQLite (driver doble, migraciones, copias, repositorios), carga del contenido con búsqueda FTS5, almacenamiento de grabaciones y log de errores, y el cliente de Claude. Escribir las suites de contrato que también deberán cumplir los dobles de BE.

**Escribe.** `server/src/adapters/**`, `server/test/contracts/**`, `server/test/adapters/**`.

**Lee.** ARCHITECTURE §2.5, §3 (entera: los puertos son tu contrato), §4 (entera), §5.17, §5.18, §6.2, §6.11 (adaptador de Anthropic al detalle), §7.9 (límites de audio), §10, §11 (filas 8, 10 y 11), §13. Usa `validateContent`, `projectContent` y los fixtures de BE-0; no los modifiques.

**Dependencias.** BE-0 integrado. Ola A, en paralelo con BE fase 1 y FE-F.

**Tareas.**
1. `sqlite/driver.js`: `openDatabase({ filename, driver })` con `auto` → `better-sqlite3` → `node:sqlite`, envoltorio común de §2.5, PRAGMAs y `transaction()` con `SAVEPOINT` para anidar. Test de paridad: la misma batería con los dos drivers (el de `better-sqlite3` se salta si no carga).
2. `sqlite/migrations/001_initial.sql` **exactamente** como §4.1 y `sqlite/migrate.js` (§4.2). Tests: desde vacío, segunda ejecución sin efectos, `user_version`, mismo esquema con ambos drivers.
3. `sqlite/backup.js`: `backupDatabase()` con `VACUUM INTO`, copia diaria (7) y previa a migración. Tests en carpeta temporal.
4. Un repositorio por puerto de §3.2 en `sqlite/repositories/` y `createSqliteAdapters(db, { clock })` en `sqlite/index.js`. Solo sentencias preparadas con parámetros `@nombre`; booleanos 0/1; JSON en columnas `*_json`.
5. Suites de contrato `server/test/contracts/<puerto>.contract.js` que exportan `run<Puerto>Contract(label, makeAdapters)` (§10.1): cada método con sus casos límite (clave de idempotencia repetida, índice único del primer intento, `upsert`, `STALE_DRAFT`, órdenes, rangos de días, tarjetas retiradas). Además, un test de forma contra `PORT_METHODS`.
6. `server/test/adapters/sqlite.contracts.test.js`: ejecuta todas las suites contra SQLite (`:memory:` o fichero temporal) con cada driver disponible.
7. `content/`: `fsContentSource` y `loadContent()` de §4.3 (lectura, validación, hash canónico, recarga solo si cambia, ficheros inválidos descartados, informe). FTS5 en `ContentRepository.search` con el saneado de §4.3. Tests con los fixtures: carga, segunda carga sin cambios, cambio → recarga, fichero roto descartado, búsqueda "teoria" → "Teoría", prefijos, consultas con comillas, `*`, `NEAR`, `OR` sin romper.
8. `storage/`: `createRecordingStorage({ dir })` (guardar, `stat`, lectura por rangos, borrar) y `createClientErrorLog({ dir })` (rota a 1 MB, conserva 3). Tests en carpeta temporal.
9. `anthropic/`: carga la skill `claude-api` antes de empezar. `createAnthropicClient({ model, timeoutMs })` con `reviewWriting` y `testKey` según §6.11: `prompt.js` (prompt de sistema y mensaje de usuario), `schema.js` (`FEEDBACK_SCHEMA`), cadena de errores, reintento sin la beta de fallback ante 400 `invalid_request_error`, validación Ajv de la salida. La fábrica acepta un `createSdkClient` inyectable para testear **sin red**: éxito, `refusal`, `max_tokens`, JSON inválido, 401, 402, 404, 429 (con `retryAfterSeconds`), 500/529, error de conexión y reintento de la beta.
10. Puntos de entrada públicos de §3.1 con esas firmas exactas.

**Aceptación:**

```bash
git merge main && npm install
npm run lint                                                   # 0 errores
npm run test:server -- test/adapters test/contracts            # en verde
LEARNISH_SQLITE_DRIVER=node:sqlite npm run test:server -- test/adapters   # en verde con el respaldo
npm run test:server                                            # toda la batería en verde
git diff --name-only main...HEAD                               # solo mis rutas
```

**Commits:**
1. `feat(db): add sqlite driver with node:sqlite fallback`
2. `feat(db): add initial schema migration and runner`
3. `feat(db): add daily and pre-migration backups`
4. `feat(db): load validated content into sqlite with fts5 search`
5. `feat(db): implement practice, attempt and progress repositories`
6. `feat(db): implement xp, badge, streak and srs repositories`
7. `feat(db): implement writing, speaking, exam and migration repositories`
8. `feat(db): add recording storage and client error log`
9. `feat(db): add claude writing feedback client`

Cada commit lleva sus suites de contrato y tests.

---

## 8. BE — fase 1: dominio, servicios, HTTP y lanzador

**Objetivo.** Implementar todas las reglas de §6 con TDD, los casos de uso con dobles en memoria, la API completa de §7 con las defensas de §11, el puente de migración y el lanzador.

**Escribe.** `server/src/main.js`, `server/src/config.js`, `server/src/domain/**`, `server/src/services/**`, `server/src/http/**`, `server/src/legacy-bridge/**`, `server/test/domain/**`, `server/test/services/**`, `server/test/http/**`, `server/test/fakes/**`, `server/test/legacy/**`, `server/test/launcher/**`, `server/vitest.config.js` (umbrales), `scripts/launch.mjs`, `LEARNISH.bat`. Puede corregir `server/src/content-schema/**` y sus tests si DB o el contenido destapan un fallo (sin cambiar el formato de §5).

**Lee.** ARCHITECTURE §3 (entera), §6 (entera), §7 (entera), §9, §10, §11, §13. Auditoría SEC-01 a SEC-03 y COR-01 a COR-14.

**Dependencias.** BE-0 integrado. Ola A, en paralelo con DB y FE-F. No importes nada de `server/src/adapters/` en tus tests: `main.js` sí importa las fábricas de DB de §3.1, que existirán al integrar.

**Tareas.**
1. **Dominio con TDD**, un módulo por regla: `components.js` (§6.1), `grading.js` (§6.2), `attempt-rules.js` (§6.3), `xp.js` y etiquetas `labelEs` (§6.4), `levels.js` (§6.5), `badges.js` (§6.6), `streak.js` y `daily-goal.js` (§6.7), `srs.js` (§6.8), `plan.js` (§6.9), `scoring.js` y `exam-timer.js` (§6.10), `legacy-import.js` con su saneado (§6.12), `album.js` y `week.js` (§6.14). Los casos salen de las tablas de §6 (§10.4).
2. **Dobles en memoria** en `server/test/fakes/`: un repositorio por puerto, `FakeClock` ajustable, almacenamiento y log en memoria, cliente de IA programable; `createFakeAdapters()` con la misma forma que `createSqliteAdapters`. `fakes.contract.test.js` ejecuta las suites de DB contra los dobles y se salta cada una si su fichero aún no existe.
3. **Servicios con TDD** (§3.4) usando los dobles, incluido `GamificationService.apply` con el orden de §6.4 y el cromo de §6.14.
4. **HTTP**: `buildApp({ services, config })` con Fastify; ganchos de seguridad de §11 (filas 1–7 y 12–13); manejador de errores con la tabla de §7.2; JSON Schema en todas las rutas; todas las rutas de §7; estáticos de §7.12 con `@fastify/static`; parser binario de audio (10 MB) y respuesta por rangos; logger sin cuerpos de petición y con `apiKey` redactada.
5. `server/test/http/security.test.js`: un test por cada fila de §11, como mínimo: `Host` ajeno, IP de red local o ausente → 403; `Sec-Fetch-Site: cross-site` en `GET` y `POST` → 403; `POST` sin `X-Learnish-Client` → 403; `Origin` ajeno con la cabecera → 403; `OPTIONS` sin `Access-Control-Allow-*`; ninguna respuesta con cabeceras CORS; `text/plain` en ruta JSON → 415; cabeceras de seguridad presentes; la clave nunca aparece en ninguna respuesta (recorre todas las rutas de ajustes); audio de 11 MB → 413; tipo de audio no admitido → 415; búsqueda con comillas y operadores → 200; error interno sin traza; en modo `dev`, `localhost:5173` aceptado.
6. `config.js` (incluye `AI_MODEL = 'claude-opus-5-5'`) y `main.js` con `startServer()` de §3.1 (cierre limpio). Un test arranca `buildApp` con los dobles en `127.0.0.1` y puerto 0 y consulta `/api/health`.
7. `legacy-bridge/` (§9.3) con tests usando los dobles y un puerto efímero (en lugar de 5173).
8. `scripts/launch.mjs` (§9.2) con helpers exportados y testeados en `server/test/launcher/`: `needsInstall()`, `needsBuild()`, `isLearnishRunning()`, `browserCommand(platform, url)`, mensajes. `LEARNISH.bat` exacto de §9.1, con CRLF.

**Aceptación:**

```bash
git merge main && npm install
npm run lint                                   # 0 errores
npm run test:server                            # en verde (las suites de contrato de DB se saltan si aún no están)
npm run coverage -w server                     # domain ≥ 90/90, services ≥ 80/70
git diff --name-only main...HEAD               # solo mis rutas
```

Además: existe `server/test/http/security.test.js` con todos los casos de la tarea 5, y existen tests de la regla del primer intento (incluida la violación del índice único simulada en los dobles), de los vacíos que cuentan como fallo, de "La mía también vale" y de la entrega de Writing que cuenta una sola vez.

**Commits** (cada uno con sus tests):
1. `feat(domain): add components, grading and first-attempt rules`
2. `feat(domain): add xp, levels, badges, streak and daily goal`
3. `feat(domain): add leitner scheduling and daily plan builder`
4. `feat(domain): add mock exam scoring and timestamp timer`
5. `feat(domain): add legacy import planning, album and week summary`
6. `test(server): add in-memory adapters and contract runner`
7. `feat(server): add practice, review and gamification services`
8. `feat(server): add progress, plan, writing, speaking and exam services`
9. `feat(server): add migration, settings and health services`
10. `feat(http): add fastify app with localhost security hooks`
11. `feat(http): expose the rest api routes`
12. `feat(http): serve the built client and recordings with ranges`
13. `feat(server): add composition root and legacy migration bridge`
14. `feat(launcher): add windows launcher and node start script`

---

## 9. FE-FOUNDATION — sistema de diseño, armazón y piezas comunes

**Objetivo.** Construir la base del cliente sobre la que trabajará la ola B: herramientas, sistema de diseño de DESIGN.md, armazón con navegación, router por registro, cliente completo de la API, caché, celebraciones, pantallas de error y servidor caído, ajustes y primer arranque, Pruebas, migración de la v1 y búsqueda.

**Escribe.** `client/index.html`, `client/vite.config.js`, `client/public/**`, `client/test/**`, `client/README.md`, `client/src/main.jsx`, `client/src/app/**`, `client/src/design/**`, `client/src/lib/**`, `client/src/features/{settings,sandbox,migration,search}/**`, `playwright.config.js`, `e2e/support/**`, `e2e/foundation.spec.js`. Borra los ficheros antiguos de `client/src` (`App.jsx`, `index.css`, `views/`, `components/`, `utils/`, `data/`) salvo `views/Pruebas.jsx`, que se mueve con `git mv` a `features/sandbox/`.

**Lee.** ARCHITECTURE §1, §2.3, §6.4–§6.7 y §6.14 (lo que muestran los chips y celebraciones), §7 (entera: escribes su cliente), §8 (entera), §10, §11 (fila 7, CSP), §13. **DESIGN.md completo y `docs/plan/design-preview.html`**: todo lo visual sale de ahí. Auditoría A11Y-01 a A11Y-05, UX-01 a UX-06, COR-04, TST-04.

**Dependencias.** BE-0 integrado. Ola A, en paralelo con DB y BE fase 1.

**Tareas.**
1. Herramientas: `vite.config.js` (plugin React, `base: '/'`, servidor en 5173 estricto, proxy `/api` → `http://127.0.0.1:5317` con `changeOrigin: false`, bloque `test` con jsdom, `test/setup.js` y umbrales de §10.3 para `src/lib/**`). Deja de usar `vite-plugin-singlefile` y pide su retirada con `DEPENDENCY REQUEST`. `index.html` en español, sin fuentes externas, con `<script src="/theme-init.js">` en `<head>`.
2. Sistema de diseño (§8.4): `tokens.css` con los tokens de DESIGN.md, temas claro y oscuro, `global.css`, `fonts.js`, sprite de iconos y `<Icon>`, formas de los cinco componentes, primitivas (Button, Card, Chip, Progress, Ring, Sticker con sus variantes, Dialog nativo, Toast, Tabs, Skeleton, EmptyState, Field, Kbd, Timer) y movimiento reducido (`html.rm`).
3. Armazón: raíl, barra superior (botón de búsqueda con `Ctrl+K`, racha, ficha de XP con nivel, avatar a Ajustes), tabbar móvil, layout `focus`, enlace de salto y landmarks; `NotFoundPage`; marcador "Esta sección está en camino".
4. Router (§8.3): registro con `import.meta.glob`, orden por especificidad, `Suspense`, `ErrorBoundary` por ruta, `useQueryParams`, `navigate`.
5. `lib/api` (§8.5): cliente con **todos** los métodos y sus JSDoc, `ApiError`, `ApiProvider`/`useApi`. Tests con `fetch` doble: cabeceras, errores de §7.2, red, tiempo agotado, `keepalive`, subida de audio.
6. `lib/query` (§8.6) y `lib/celebrations` (§8.7): cola de eventos desde `Rewards`, toasts, vuelo de XP, cromo que se pega, diálogo de subida de nivel, confeti (propio si DESIGN.md lo define; si no, `canvas-confetti`), movimiento reducido. Tests de la traducción `Rewards` → eventos y del orden de la cola.
7. `ServerDownScreen` (§8.9), `ErrorBoundary` con informe a `/api/client-errors` (§8.10), `useDayChange` (§8.15).
8. `features/settings`: `/settings` (nombre, fecha del examen, objetivo diario 10–200, tema, movimiento, clave de API con guardar/probar/borrar enmascarada, consentimiento de IA, uso de hoy y coste estimado, estado del contenido, estado de la importación, carpeta de datos) y `/welcome` (§8.8).
9. `features/sandbox`: Pruebas movido; sustituye solo los estilos importados de `shared.jsx` por estilos locales y conserva el contador y el comentario "Tu zona: añade aquí tus propios experimentos". **Siempre visible en la navegación.**
10. `features/migration` (§8.11): `sanitizeLegacyState` con TDD (todos los estados corruptos de la lista) y `useLegacyMigration`.
11. Búsqueda (§8.12): `app/CommandPalette.jsx` y `features/search` (`/search`).
12. E2E: `playwright.config.js` (§10.5), `e2e/support/global-setup.js` (vacía `test-results/e2e-data`) y `e2e/foundation.spec.js`: carga, navegación con Pruebas visible, cambio de tema que persiste, clave guardada y enmascarada, la paleta encuentra la ficha de los fixtures.

**Aceptación:**

```bash
git merge main && npm install
npm run lint                                   # 0 errores
npm run test:client                            # en verde
npm run coverage -w client                     # src/lib ≥ 80/70
npm run build                                  # compila
rg -n "fonts.googleapis|fonts.gstatic|unpkg|jsdelivr|cdnjs" client/dist   # sin resultados
git diff --name-only main...HEAD               # solo mis rutas (y los borrados de client/src antiguos)
```

Si al terminar DB y BE fase 1 ya están en `main`: `npm run e2e -- e2e/foundation.spec.js` en verde. Si no, indícalo en PENDIENTE y el orquestador lo ejecutará al integrar.

**Commits:**
1. `chore(client): rebuild vite config for the local server and drop single-file build`
2. `refactor(client): remove the legacy single-state app and move pruebas to the sandbox feature`
3. `feat(client): add design tokens, fonts, icon sprite and themes`
4. `feat(client): add ui primitives and stickers`
5. `feat(client): add app shell with rail, topbar and mobile tabbar`
6. `feat(client): add hash router with feature registry`
7. `feat(client): add api client for the full rest contract`
8. `feat(client): add query client and rewarding mutations`
9. `feat(client): add celebration queue with confetti and level-up`
10. `feat(client): add error boundaries, server-down screen and day change`
11. `feat(settings): add profile, appearance and ai key settings with onboarding`
12. `feat(migration): import the legacy localStorage state safely`
13. `feat(search): add command palette and search page`
14. `test(e2e): add playwright setup and foundation smoke test`

---

## 10. FE-LEARN — práctica, Listening, Writing, Speaking y simulacros

**Objetivo.** Construir todo lo que sirve para **responder**: catálogo y reproductor de tareas de todos los tipos, repaso de errores, mini-tests, motor de Listening, Writing con autoevaluación, modelo y feedback de IA, Speaking con grabación y temporizadores, y simulacros completos con informe.

**Escribe.** `client/src/features/practice/**`, `client/src/features/listening/**`, `client/src/features/writing/**`, `client/src/features/speaking/**`, `client/src/features/exams/**`, `e2e/learn.spec.js`.

**Lee.** ARCHITECTURE §5 (forma de las tareas públicas), §6.2, §6.3, §6.10, §6.11, §7.3, §7.4, §7.8, §7.9, §7.10, §8 (sobre todo §8.3, §8.5–§8.7, §8.13, §8.14), §13. DESIGN.md y `design-preview.html` (pantalla de práctica, reproductor, simulacro, Writing, Speaking). Auditoría UX-05, UX-06, RDY-04, A11Y-03.

**Dependencias.** FE-F, BE fase 1 y DB integrados (ola B). El contenido real puede no estar completo: los E2E usan los fixtures.

**Tareas.**
1. `/practice` con pestañas por paper y tipos (recuento y precisión), y `/practice/type/:type`.
2. Reproductor `/practice/task/:taskId` con un renderizador por tipo: `rue.p1` (huecos en línea y panel de opciones con teclado), `rue.p2`/`rue.p3` (campos en línea; raíz al final de la línea), `rue.p4` (frase, clave, campo con contador de 2–5 palabras y aviso si falta la clave), `rue.p5`, `rue.p6` (banco de frases), `rue.p7` (secciones y afirmaciones), `drill` y `listening.p1`–`p4`. Flujo: crear sesión → responder (inmediato en elección; "Comprobar" con aviso de vacíos en texto) → corrección con respuesta, variantes aceptadas y explicación, "La mía también vale" y "Reportar error" → terminar → resultados con el cromo y las recompensas (`useRewardingMutation`).
3. Repaso de errores `/review/errors/play`: cola, pregunta suelta con su `context` o tarea completa en `mode=review`.
4. Modo mini-test (`?mode=minitest&return=/theory/<id>`) con mensaje de aprobado (≥ 80 %).
5. Listening: `tts.js` con TDD en las funciones puras (§8.14), selector y avisos de voz, reglas de práctica y de examen (§8.13), transcripción tras responder.
6. Writing: `/writing`, editor (guardado con `version` tras 3 s y al perder el foco, copia local temporal si no hay servidor, contador de palabras, sin corrector), entrega con aviso fuera de 140–190, `/writing/submission/:id` (autoevaluación con descriptores de los 4 criterios, modelo tras entregar, feedback de IA con sus estados y errores, aviso con enlace a Ajustes si falta clave o consentimiento), manejo de `STALE_DRAFT`.
7. Speaking: `/speaking` y `/speaking/task/:taskId` con examinador por TTS, cuentas atrás de §8.13, grabadora (`recorder.js` con TDD en `pickMimeType` y `recorderReducer`), escenas de la Parte 2 dibujadas con las `keywords` y el sprite del diseño, lista de grabaciones (escuchar, borrar) y autoevaluación de 5 criterios.
8. Simulacros: `/exams` (empezar en "Modo examen" o "Modo práctica", reanudar), ejecución (papers en orden, temporizador con latidos y `keepalive`, avisos a 10/5/1 min, guardado de respuestas, navegador con "marcar pregunta" local, Listening automático, Writing con elección de la Parte 2, Speaking guiado, confirmaciones, entrega al llegar a 0) e informe (cinco componentes, global "Estimación", grado, partes, fallos con explicación, recordatorio de autoevaluar Writing y Speaking).
9. Tests de componentes con API doble: responder y corregir, aviso de vacíos, aceptar respuesta, guardado de borrador con versión obsoleta, entrega de paper.
10. `e2e/learn.spec.js`: tarea de Open Cloze de los fixtures (responder, corrección, toast de XP); Writing (escribir, entregar, autoevaluar, ver el modelo); simulacro (empezar, responder, entregar el paper de Reading & Use of English y ver su resultado).

**Aceptación:**

```bash
git merge main && npm install
npm run lint                                   # 0 errores
npm run test:client                            # en verde
npm run build
npm run e2e -- e2e/learn.spec.js               # en verde
git diff --name-only main...HEAD               # solo mis rutas
```

**Commits:**
1. `feat(practice): add practice catalog and task lists`
2. `feat(practice): add task player for use of english parts 1 to 4`
3. `feat(practice): add reading parts 5 to 7 renderers`
4. `feat(practice): add error review session and mini-test mode`
5. `feat(listening): add speech synthesis engine and listening renderers`
6. `feat(writing): add writing editor with autosave and submission`
7. `feat(writing): add self-assessment, model answer and ai feedback`
8. `feat(speaking): add speaking session with recorder and timers`
9. `feat(exams): add mock exam runner with timed papers`
10. `feat(exams): add mock exam report`
11. `test(e2e): add learning flows smoke test`

---

## 11. FE-STUDY — Inicio, plan, progreso, repaso, vocabulario, teoría y logros

**Objetivo.** Construir todo lo que sirve para **orientarse y repasar**: Inicio con el plan de hoy, progreso por los cinco componentes, resumen de repaso, tarjetas de vocabulario, teoría y la página de logros (álbum, insignias y niveles).

**Escribe.** `client/src/features/dashboard/**`, `client/src/features/plan/**`, `client/src/features/progress/**`, `client/src/features/review/**`, `client/src/features/flashcards/**`, `client/src/features/theory/**`, `client/src/features/achievements/**`, `e2e/study.spec.js`.

**Lee.** ARCHITECTURE §6.1, §6.4–§6.9, §6.14, §7.3 (teoría), §7.5, §7.6, §8 (sobre todo §8.3, §8.5–§8.7, §8.13, §8.15), §13. DESIGN.md y `design-preview.html` (Inicio, álbum, progreso, tarjetas, teoría).

**Dependencias.** FE-F, BE fase 1 y DB integrados (ola B).

**Tareas.**
1. Inicio `/`: titular con la cuenta atrás ("Faltan N días"), frase del foco del plan, fecha del examen con "Cambiar fecha", botones "Empezar el plan de hoy" (primer ítem pendiente) y "Repasar N errores", objetivo y racha con los puntos de la semana, plan de hoy (minutos, XP, hechos), álbum en miniatura, anillos de los cinco componentes (`summary?days=30`, rúbrica media en Writing y Speaking), actividad (XP por día de 14 días con línea de objetivo) y "Dónde reforzar".
2. `/plan`: plan con progreso por ítem y "Regenerar".
3. `/progress`: componentes con escala estimada ("Estimación orientativa"), tabla por tipo, historial (precisión y XP), resultados de simulacros y totales.
4. `/review`: errores vencidos, activos y retirados con acceso a `/review/errors/play`; resumen de vocabulario con acceso a `/flashcards`.
5. Vocabulario: `/flashcards` (mazos) y `/flashcards/:deck` (cola con vencidas primero y nuevas hasta el límite, volteo animado, notas "Otra vez", "Difícil", "Bien", "Fácil" con teclado `1`–`4` y espacio para voltear, una repetición de "Otra vez" por sesión, resumen final con recompensas, `?card=` abre una tarjeta concreta).
6. Teoría: `/theory` (Gramática y Guías del examen, con leída y mini-test) y `/theory/:id` (secciones con el renderizador de negrita y cursiva, tablas, ejemplos con `lang="en"`, errores típicos, consejos, "Marcar como leída", "Hacer el mini-test" → `/practice/task/<mt>?mode=minitest&return=/theory/<id>`).
7. Logros `/achievements`: páginas del álbum (cromos conseguidos con su nota y huecos vacíos numerados), página de insignias (lámina por nivel y progreso), escalera de niveles 1–20 (actual resaltado, XP hasta el siguiente) y últimos movimientos de XP.
8. Tests de componentes con API doble: Inicio con plan y anillos, flujo de tarjetas, marcar ficha como leída, álbum con huecos y cromos; helpers puros (puntos de la semana, escalas de las gráficas) con TDD.
9. `e2e/study.spec.js`: Inicio muestra el plan con los fixtures; calificar una tarjeta da XP; marcar una ficha como leída; Logros muestra el nivel y el álbum.

**Aceptación:**

```bash
git merge main && npm install
npm run lint                                   # 0 errores
npm run test:client                            # en verde
npm run build
npm run e2e -- e2e/study.spec.js               # en verde
git diff --name-only main...HEAD               # solo mis rutas
```

**Commits:**
1. `feat(dashboard): add home with countdown, goal, streak and plan`
2. `feat(dashboard): add component rings, activity chart and focus card`
3. `feat(plan): add daily plan page`
4. `feat(progress): add progress page with estimated scale`
5. `feat(review): add review overview`
6. `feat(flashcards): add decks and spaced repetition card session`
7. `feat(theory): add theory index and topic sheets`
8. `feat(achievements): add sticker album, badges and level ladder`
9. `test(e2e): add study flows smoke test`

---

## 12. CONTENT-REVIEW — revisión de contenido (solo lectura)

**Objetivo.** Verificar **cada clave** y cada explicación de un lote de contenido, la fidelidad al formato oficial, el inglés británico de nivel B2 y la originalidad. No escribe ficheros: devuelve un informe y un registro.

**Entrada.** El orquestador le da la lista de ficheros de un lote (los de C1, C2 o C3, ya integrados en `main`).

**Lee.** ARCHITECTURE §5 (entera), §6.2 (qué variantes ya cubre la normalización), §6.3. Auditoría §3.4 y §6.

**Procedimiento, por fichero:**
1. **Resuelve cada pregunta sin mirar la clave** y compara. En elección múltiple, confirma que solo una opción es defendible.
2. Respuestas escritas: busca variantes correctas que falten (sin contar las que la normalización ya absorbe: contracciones, tildes, cifras, ortografía US/UK del diccionario).
3. Explicaciones en español: correctas, claras, con el porqué de la clave y del distractor tentador.
4. Formato (§5): recuentos, Parte 1 léxica, Partes 2–3 de una palabra, KWT de 2–5 palabras con la clave intacta, distractor de la Parte 6, todas las secciones de la Parte 7, respuestas literales en Listening 2, modelos de Writing de 140–190 palabras, estructura de Speaking.
5. Inglés británico, nivel B2 (C1 puntual en las Partes 5–7) y temas apropiados.
6. Originalidad: marca cualquier texto que parezca copiado de material publicado.
7. Calcula el hash del JSON canónico: `node -e "const f=require('fs');const c=require('crypto');console.log(c.createHash('sha256').update(JSON.stringify(JSON.parse(f.readFileSync(process.argv[1],'utf8')))).digest('hex'))" <fichero>`.

**Salida** (su respuesta final):

```text
RESUMEN: <n ficheros>, <n preguntas>, BLOCKER <n>, MAJOR <n>, MINOR <n>
HALLAZGOS:
| fichero | pregunta | severidad | problema | arreglo propuesto |
REGISTRO (JSON):
{ "<id>": { "sha256": "<hash>", "verdict": "ok" | "fix", "reviewedAt": "YYYY-MM-DD" }, ... }
```

Severidad: **BLOCKER** = clave errónea, ambigüedad, formato inválido o posible copia; **MAJOR** = falta una variante habitual o la explicación confunde; **MINOR** = estilo, ortografía, nivel.

El orquestador manda BLOCKER y MAJOR al agente dueño del fichero, que los corrige en su rama; después se revisan de nuevo solo los ficheros cambiados. Los MINOR se arreglan si el dueño tiene tiempo.

---

## 13. Ola C — integración (orquestador)

**Orden de merge:** BE-0 → contenido (C1, C2, C3, según terminen) → DB → BE fase 1 → FE-F → FE-LEARN y FE-STUDY.

**Por cada rama**, desde el repo principal:

```bash
git checkout main
git merge --no-ff agent/<id> -m "chore(integration): merge agent/<id>"
npm install                       # solo si cambió package-lock.json
npm run check                     # lint + validación de contenido + tests + build
```

**Hitos:**

| Momento | Acción |
|---|---|
| Tras DB y BE fase 1 | `npm run test:server`: `fakes.contract.test.js` ya ejecuta todas las suites contra los dobles. Fallos → al dueño (DB si la suite está mal, BE si el doble está mal). Primer arranque real: `LEARNISH_NO_BROWSER=1 npm start` y `curl -s http://127.0.0.1:5317/api/health`. |
| Peticiones de dependencias | Aplicarlas en `main` (p. ej. `npm uninstall vite-plugin-singlefile -w client`) con `chore(deps): ...`. |
| Tras FE-F | Cambiar `.claude/launch.json` a `npm run dev` en el puerto 5173 (`chore(dev): run the monorepo dev server from the preview config`). Ejecutar `npm run e2e -- e2e/foundation.spec.js`. |
| Cada lote de contenido integrado | CONTENT-REVIEW → arreglos del dueño → nueva revisión de lo cambiado → guardar el registro en `content/review-ledger.json` (`chore(content): record content review ledger`). |
| Todo el contenido integrado | `npm run validate:content -- --strict` con 0 errores. |
| Todo integrado | `npm run check`, `npm run coverage`, `npm run e2e`, y `LEARNISH_SQLITE_DRIVER=node:sqlite npm run test:server`. |

**Prueba del lanzador** (Git Bash):

```bash
LEARNISH_NO_BROWSER=1 cmd //c LEARNISH.bat &      # primer arranque: instala si hace falta, compila, migra, carga
curl -s http://127.0.0.1:5317/api/health           # status ok, recuentos de contenido, driver
curl -s -o /dev/null -w "%{http_code}\n" -H "Host: evil.example:5317" http://127.0.0.1:5317/api/health   # 403
curl -s -o /dev/null -w "%{http_code}\n" -X POST -H "Content-Type: application/json" -d "{}" http://127.0.0.1:5317/api/plan/today/regenerate   # 403 sin X-Learnish-Client
LEARNISH_NO_BROWSER=1 cmd //c LEARNISH.bat          # segundo arranque: detecta la instancia y sale
ls data/backups                                      # copia del día creada
```

Para parar el servidor de la prueba, cierra el proceso de Node que quedó en segundo plano. Comprueba también en la vista previa (`learnish-dev`) que la migración de la v1 se ejecuta si existe `b2prep_state_v2` en `localhost:5173`.

---

## 14. Ola D — revisión doble ciega e informe final

1. Con la skill `judgment-day`, lanza los jueces A y B (solo lectura, sin ver el informe del otro) sobre el diff `cfa4bc5..main`. Foco: seguridad de §11, regla del primer intento, tablas de puntuación y XP, robustez de la migración, accesibilidad básica, manejo de errores de la IA y una muestra de claves de contenido.
2. Sintetiza los hallazgos en los que coinciden y los confirmados. **No uses un agente de arreglos aparte**: cada arreglo lo hace el agente dueño del fichero según §1 (así se respetan la propiedad estricta y el límite de 8 escritores).
3. Vuelve a juzgar lo cambiado; como máximo dos rondas.
4. Informe final al usuario (en español, breve): qué hay, cómo arrancar (doble clic en `LEARNISH.bat`), qué son estimaciones, límites conocidos (voces TTS, notas de simulacro orientativas, coste de la IA y que el fallback de rechazos de Claude está activado) y siguientes pasos. Cierra la sesión con `mem_session_summary` si engram está disponible.
