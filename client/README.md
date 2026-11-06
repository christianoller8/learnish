# Cliente de LEARNISH

React 19 + Vite 8. Se compila a `client/dist` y lo sirve el servidor local (`http://127.0.0.1:5317`). Visual y movimiento: `docs/plan/DESIGN.md`. Contratos: `docs/plan/ARCHITECTURE.md` (§7 API, §8 cliente).

## Comandos (desde la raíz)

| Comando | Para qué |
|---|---|
| `npm run dev` | API (5317) y Vite (`http://localhost:5173`, proxy `/api`) |
| `npm run test:client` | Vitest + Testing Library (jsdom) |
| `npm run coverage -w client` | Cobertura con umbrales para `src/lib` (80 % líneas, 70 % ramas) |
| `npm run build` | Compila a `client/dist` |
| `npm run e2e` | Compila y ejecuta Playwright (Edge del sistema). Sin servidor real usa `e2e/support/mock-server.mjs` |

## Estructura

```text
src/
├─ main.jsx          monta <App/>
├─ app/              App, ThemeProvider, AppShell (raíl, barra superior, tabbar), router, paleta Ctrl+K, errores
├─ design/           tokens.css, global.css, fonts.js, iconos (sprite), primitivas (design/index.js)
├─ lib/              api/ (cliente REST), query/ (claves, mutaciones), celebrations/, toast/, router/, search/, utils/
└─ features/         una carpeta por funcionalidad; cada una exporta sus rutas en routes.js
```

Reglas: el servidor es la fuente de verdad (TanStack Query); estilos con CSS Modules y variables de `tokens.css` (sin colores, radios ni duraciones literales); español de España en la interfaz y `lang="en"` en el inglés del examen.

## Añadir una pantalla

1. Crea `features/<nombre>/routes.js` con `export const routes = [{ path, component: lazy(...), titleEs, layout? }]`. `layout: 'focus'` oculta la navegación.
2. Pide datos con las claves de `lib/query/keys.js` y el cliente de `useApi()`.
3. Para mutaciones que dan XP usa `useRewardingMutation`: celebra `rewards` e invalida lo derivado.

## Celebraciones

`celebrate(rewards)` (o `useRewardingMutation`) encola XP, cromo, insignias, objetivo, racha y subida de nivel. Marca en el DOM el escenario del cromo con `data-sticker-stage` y deja que `<Slot number>` ponga `data-sticker-slot`. Durante un simulacro: `holdCelebrations()` al empezar y `releaseCelebrations()` al abrir el informe.

## Datos antiguos

`features/migration` importa una sola vez el `localStorage` de la versión 1 (`b2prep_state_v2`) cuando se abre la app en el origen `http://localhost:5173`. La clave antigua no se borra.
