# Learnish · tu entrenador del Cambridge B2 First

App personal para preparar el B2 First en tu PC. Incluye:

- práctica de las cuatro pruebas con contenido original revisado;
- dos simulacros completos con nota estimada en la escala Cambridge;
- repaso de errores con repetición espaciada, vocabulario y teoría;
- gamificación con XP, niveles, insignias y un álbum de cromos.

Funciona sin internet; solo la corrección opcional de Writing con IA necesita conexión.

## Arranque rápido

1. Haz doble clic en **`LEARNISH.bat`**. Necesita Node.js 22.12 o superior.
2. La primera vez instala lo necesario y prepara la app, y tarda unos minutos. Después se abre el navegador en `http://127.0.0.1:5317`.
3. Completa la bienvenida: nombre, fecha del examen y objetivo diario.
4. Deja abierta la ventana negra mientras estudias y ciérrala cuando termines. Tu progreso se guarda solo.

## Detalles

| Tema | Cómo funciona |
|---|---|
| Tus datos | En `data/`: base SQLite, grabaciones de Speaking, copias diarias (7 días) y logs. No entra en git. |
| Corrección con IA | En **Ajustes → Feedback con IA**, pega tu clave de Anthropic y acepta el envío. La clave se queda en tu PC y nunca vuelve al navegador. Hay un tope de 20 correcciones al día, a unos 0,07–0,17 US$ cada una. |
| Voz de Listening | Usa la voz del navegador. En Ajustes puedes elegir una británica (Hazel, Susan, George en Windows). |
| Puerto ocupado | Abre una consola en esta carpeta y escribe `set LEARNISH_PORT=5320`, después `LEARNISH.bat`. |
| Progreso de la v1 | Al primer arranque se importa el progreso de la versión antigua si existe: días de estudio, fecha de examen y borrador. |

## Para desarrollar

| Comando | Para qué |
|---|---|
| `npm run dev` | API en 5317 y Vite en 5173, con recarga en caliente |
| `npm test` | Tests de servidor y cliente (Vitest) |
| `npm run e2e` | Tests de extremo a extremo con Playwright y el Edge del sistema |
| `npm run validate:content -- --strict` | Valida todo el contenido |
| `npm run check` | Lint, contenido, tests y build |

## Estructura

| Carpeta | Qué hay |
|---|---|
| `client/` | React 19 + Vite, con el diseño «El álbum» |
| `server/` | Fastify + SQLite, con arquitectura hexagonal (dominio, servicios, puertos y adaptadores) |
| `content/` | Tareas, teoría, vocabulario y simulacros en JSON. Todo está revisado; el registro de revisión está en `content/review-ledger.json`. |
| `docs/` | Auditoría, arquitectura, diseño, plan de trabajo e informe final |
| `scripts/launch.mjs`, `LEARNISH.bat` | El lanzador |

## Siguiente paso

Lee [`docs/INFORME-FINAL.md`](docs/INFORME-FINAL.md): qué se construyó, cómo se verificó y qué queda pendiente.
