# B2 First Study Coach

React 18 + Vite study app for the Cambridge B2 First exam. Plain JS, inline styles, no backend.

## Run

```bash
npm install
npm run dev       # dev server
npm run build     # production build (single inlined dist/index.html)
npm run preview   # serve the build
```

## Structure

```
src/
  App.jsx            all state + actions; renders the active view
  data/content.js    exam date, SECTIONS, theory, exercises, exams (static content)
  utils/state.js     defaultState, load/persist, streak, history, simulacro timer
  utils/answers.js   typed-answer normalization and scoring
  components/        Sidebar, Topbar, Icons, shared styles and widgets
  views/             Dashboard, Teoria, Practica, Simulacros, Progreso, Pruebas
```

`Pruebas` is a personal sandbox (not part of the study flow). Simulacros have timers only; real exam questions are still pending.

## State

Persisted to `localStorage` under `b2prep_state_v2` (older `v1` data is discarded).

```
activeSection, theoryOpenId
stats:   { reading|writing|listening|speaking: { correct, total } }
streak, lastStudyDate ('YYYY-MM-DD', local)   +1 per calendar day, resets to 1 after a gap
history: [{ date, correct, total }]           one entry per day with graded answers
practice: { currentType, mcqAnswers, mcqCounted, typedAnswers, typedChecked,
            writingText, writingSavedAt, writingSavedText, writingCounted }
simulacro: { activeExamId, sectionIndex, secondsLeft, running, endsAt, lastTickAt, examStatus }
todayTasks
```

Scoring rules: MCQ counts the first attempt per question only (Reiniciar never double-counts); typed exercises count answered items once per attempt cycle; writing counts once per distinct saved text. The simulacro timer uses `endsAt` timestamps and always reloads paused.
