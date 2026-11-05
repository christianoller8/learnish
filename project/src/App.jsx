import { useState, useEffect } from 'react';
import { SKILL_META, THEORY_TOPICS, EXERCISE_TYPES, EXAMS, SECTIONS, WRITING_MIN, WRITING_MAX, getTypedItems, countWords } from './data/content.js';
import {
  loadInitialState, STORAGE_KEY, registerStudy, currentStreak, addResult, dateKey,
  advanceSection, settleTimer, pauseTimer, resumeTimer, startExamState, abortExamState, remainingSeconds,
} from './utils/state.js';
import { scoreTyped, hashText } from './utils/answers.js';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import Dashboard from './views/Dashboard.jsx';
import Teoria from './views/Teoria.jsx';
import Practica from './views/Practica.jsx';
import Simulacros from './views/Simulacros.jsx';
import Progreso from './views/Progreso.jsx';
import Pruebas from './views/Pruebas.jsx';


export default function App() {
  const [state, setState] = useState(loadInitialState);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }, [state]);

  // Timer: remaining time comes from timestamps (endsAt), so the tick only refreshes the view
  // and advances sections that expired, even if the tab was throttled in the background.
  useEffect(() => {
    if (!state.simulacro.running) return;
    const tick = () => setState(s => settleTimer(s, Date.now()));
    const id = setInterval(tick, 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [state.simulacro.running, state.simulacro.activeExamId, state.simulacro.sectionIndex]);

  const setSection = (id) => setState(s => ({ ...s, activeSection: id }));

  const markStudiedToday = () => setState(s => registerStudy(s));

  const toggleTask = (id) => setState(s => ({ ...s, todayTasks: s.todayTasks.map(t => t.id === id ? { ...t, done: !t.done } : t) }));

  const openTheory = (id) => setState(s => ({ ...s, theoryOpenId: id }));
  const closeTheory = () => setState(s => ({ ...s, theoryOpenId: null }));

  const openExerciseType = (id) => setState(s => ({ ...s, practice: { ...s.practice, currentType: id } }));
  const closePractice = () => setState(s => ({ ...s, practice: { ...s.practice, currentType: null } }));

  // MCQ: only the first answer of each question counts in stats (resetting never double-counts).
  const selectMcq = (typeId, qid, optIndex, correctIndex) => {
    setState(s => {
      const key = typeId + '_' + qid;
      if (s.practice.mcqAnswers[key] !== undefined) return s;
      const practice = { ...s.practice, mcqAnswers: { ...s.practice.mcqAnswers, [key]: optIndex } };
      if (s.practice.mcqCounted[key]) return { ...s, practice };
      practice.mcqCounted = { ...s.practice.mcqCounted, [key]: true };
      return addResult({ ...s, practice }, 'reading', optIndex === correctIndex ? 1 : 0, 1);
    });
  };

  const resetMcq = (typeId) => setState(s => {
    const mcqAnswers = {};
    Object.keys(s.practice.mcqAnswers).forEach(k => { if (!k.startsWith(typeId + '_')) mcqAnswers[k] = s.practice.mcqAnswers[k]; });
    return { ...s, practice: { ...s.practice, mcqAnswers } };
  });

  const setTypedValue = (typeId, itemId, value) => {
    setState(s => {
      const typeAnswers = { ...(s.practice.typedAnswers[typeId] || {}), [itemId]: value };
      return { ...s, practice: { ...s.practice, typedAnswers: { ...s.practice.typedAnswers, [typeId]: typeAnswers } } };
    });
  };

  // Typed: one check per attempt cycle; only answered items count; "Reintentar" clears answers and starts a new cycle.
  const checkTyped = (typeId) => {
    setState(s => {
      if (s.practice.typedChecked[typeId]) return s;
      const def = EXERCISE_TYPES.find(e => e.id === typeId);
      if (!def) return s;
      const { attempted, correct } = scoreTyped(getTypedItems(typeId), s.practice.typedAnswers[typeId]);
      if (attempted === 0) return s;
      const next = { ...s, practice: { ...s.practice, typedChecked: { ...s.practice.typedChecked, [typeId]: true } } };
      return addResult(next, def.skillKey, correct, attempted);
    });
  };

  const retryTyped = (typeId) => setState(s => ({
    ...s,
    practice: { ...s.practice, typedAnswers: { ...s.practice.typedAnswers, [typeId]: {} }, typedChecked: { ...s.practice.typedChecked, [typeId]: false } },
  }));

  const onWritingChange = (e) => { const v = e.target.value; setState(s => ({ ...s, practice: { ...s.practice, writingText: v } })); };

  // Writing: each distinct saved text counts once; saving unchanged text again does not add stats.
  const saveWriting = () => {
    setState(s => {
      const text = s.practice.writingText;
      if (!text.trim()) return s;
      const hash = hashText(text);
      const practice = { ...s.practice, writingSavedAt: Date.now(), writingSavedText: text };
      if (s.practice.writingCounted.includes(hash)) return { ...s, practice };
      practice.writingCounted = [...s.practice.writingCounted, hash].slice(-100);
      const wc = countWords(text);
      return addResult({ ...s, practice }, 'writing', wc >= WRITING_MIN && wc <= WRITING_MAX ? 1 : 0, 1);
    });
  };

  const startExam = (examId) => {
    const exam = EXAMS.find(e => e.id === examId);
    if (exam) setState(s => startExamState(s, exam));
  };

  const toggleRunning = () => setState(s => (s.simulacro.running ? pauseTimer(s) : resumeTimer(s)));
  const nextSection = () => setState(s => advanceSection(s));
  const abortExam = () => setState(s => abortExamState(s));

  /* ---- derived values ---- */
  // null = no exam date set; negative = exam already happened.
  const examDay = state.examDate ? new Date(state.examDate + 'T00:00:00') : null;
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const daysLeft = examDay && !isNaN(examDay) ? Math.round((examDay - todayStart) / 86400000) : null;
  const examLabel = daysLeft === null ? '' : examDay.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const setExamDate = (value) => setState(s => ({ ...s, examDate: value || null }));
  const studiedToday = state.lastStudyDate === dateKey();
  const streak = currentStreak(state);
  const pctOf = (key) => { const st = state.stats[key]; return st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0; };
  const exercisesCompleted = Object.values(state.stats).reduce((sum, st) => sum + st.total, 0);
  const examsCompletedCount = Object.values(state.simulacro.examStatus).filter(v => v === 'completed').length;

  const theoryOpenData = state.theoryOpenId ? THEORY_TOPICS.find(t => t.id === state.theoryOpenId) : null;
  const currentTypeDef = EXERCISE_TYPES.find(e => e.id === state.practice.currentType);

  const progressBars = Object.keys(SKILL_META).map(key => {
    const meta = SKILL_META[key];
    const st = state.stats[key];
    return { key, label: meta.label, pct: pctOf(key), color: meta.color, detail: st.correct + '/' + st.total, total: st.total };
  });
  // Weakest skill among those with data; null while nothing has been practised.
  const weakest = progressBars.filter(p => p.total > 0).reduce((min, p) => (!min || p.pct < min.pct ? p : min), null);
  const secondsLeft = remainingSeconds(state.simulacro);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', fontFamily: "'Inter',sans-serif", color: '#1F2937', background: '#F4F8F7' }}>
      <Sidebar activeSection={state.activeSection} setSection={setSection} daysLeft={daysLeft} examLabel={examLabel} />

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Topbar streak={streak} />

        <div style={{ padding: '0 34px 40px 34px', flex: 1 }}>
          {state.activeSection === SECTIONS.DASHBOARD && (
            <Dashboard
              daysLeft={daysLeft}
              examDate={state.examDate}
              examLabel={examLabel}
              setExamDate={setExamDate}
              studiedToday={studiedToday}
              markStudiedToday={markStudiedToday}
              streak={streak}
              pctOf={pctOf}
              exercisesCompleted={exercisesCompleted}
              examsCompletedCount={examsCompletedCount}
              todayTasks={state.todayTasks}
              toggleTask={toggleTask}
              history={state.history}
            />
          )}

          {state.activeSection === SECTIONS.TEORIA && (
            <Teoria theoryOpenData={theoryOpenData} openTheory={openTheory} closeTheory={closeTheory} />
          )}

          {state.activeSection === SECTIONS.PRACTICA && (
            <Practica
              currentTypeDef={currentTypeDef}
              practice={state.practice}
              openExerciseType={openExerciseType}
              closePractice={closePractice}
              selectMcq={selectMcq}
              resetMcq={resetMcq}
              setTypedValue={setTypedValue}
              checkTyped={checkTyped}
              retryTyped={retryTyped}
              onWritingChange={onWritingChange}
              saveWriting={saveWriting}
            />
          )}

          {state.activeSection === SECTIONS.SIMULACROS && (
            <Simulacros
              simulacro={state.simulacro}
              secondsLeft={secondsLeft}
              startExam={startExam}
              toggleRunning={toggleRunning}
              nextSection={nextSection}
              abortExam={abortExam}
            />
          )}

          {state.activeSection === SECTIONS.PROGRESO && (
            <Progreso progressBars={progressBars} weakest={weakest} history={state.history} />
          )}

          {state.activeSection === SECTIONS.PRUEBAS && (
            <Pruebas />
          )}
        </div>
      </div>
    </div>
  );
}
