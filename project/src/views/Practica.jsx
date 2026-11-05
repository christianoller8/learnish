import {
  EXERCISE_TYPES, MCQ_QUESTIONS, getTypedItems, WRITING_PROMPT, WRITING_MIN, WRITING_MAX, countWords, SKILL_META, TEAL,
} from '../data/content.js';
import { isTypedCorrect } from '../utils/answers.js';
import { cardStyle, h1Style, subStyle, backBtnStyle, resetBtnStyle } from '../components/shared.jsx';

export default function Practica({
  currentTypeDef, practice, openExerciseType, closePractice,
  selectMcq, resetMcq, setTypedValue, checkTyped, retryTyped, onWritingChange, saveWriting,
}) {
  return (
    <div>
      <h1 style={h1Style}>Práctica</h1>
      <p style={subStyle}>Ejercicios sueltos por tipo de tarea, con corrección al instante.</p>

      {!currentTypeDef && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18 }}>
          {EXERCISE_TYPES.map(ex => (
            <button key={ex.id} type="button" onClick={() => openExerciseType(ex.id)} style={{ ...resetBtnStyle, ...cardStyle, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span style={{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, color: 'white', background: ex.color }}>{SKILL_META[ex.skillKey].label}</span>
              <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14.5, color: '#1F2937' }}>{ex.title}</div>
              <div style={{ fontSize: 12.5, color: '#7A9490', lineHeight: 1.5 }}>{ex.desc}</div>
              <span style={{ fontSize: 12, fontWeight: 600, color: TEAL, marginTop: 4 }}>{ex.count + (ex.count === 1 ? ' tarea' : ' preguntas')} · Empezar →</span>
            </button>
          ))}
        </div>
      )}

      {currentTypeDef && currentTypeDef.kind === 'mcq' && (
        <div style={{ ...cardStyle, padding: 26 }}>
          <button onClick={closePractice} style={backBtnStyle}>← Volver a Práctica</button>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 17, color: '#16413C', marginBottom: 16 }}>Multiple Choice Cloze</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {MCQ_QUESTIONS.map((q, qi) => {
              const key = currentTypeDef.id + '_' + q.id;
              const selected = practice.mcqAnswers[key];
              const answered = selected !== undefined;
              return (
                <div key={q.id} style={{ border: '1px solid #EEF3F2', borderRadius: 16, padding: 16 }}>
                  <div style={{ fontSize: 14, color: '#1F2937', marginBottom: 12 }}>{qi + 1}. {q.text}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {q.options.map((opt, oi) => {
                      let bg = '#F4F8F7', border = '#E7EEEC', color = '#374151';
                      if (answered) {
                        if (oi === q.correct) { bg = '#E3F6E9'; border = '#3EAE5C'; color = '#256B39'; }
                        else if (oi === selected) { bg = '#FDE7E7'; border = '#E0605A'; color = '#8C3530'; }
                      }
                      return (
                        <button key={oi} onClick={() => selectMcq(currentTypeDef.id, q.id, oi, q.correct)}
                          style={{ textAlign: 'left', padding: '10px 14px', borderRadius: 10, border: `1.5px solid ${border}`, background: bg, color, fontSize: 13, cursor: answered ? 'default' : 'pointer', fontWeight: 500 }}>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {answered && (
                    <div style={{ marginTop: 10, fontSize: 12.5, padding: '10px 12px', borderRadius: 10, background: selected === q.correct ? '#EAF7EE' : '#FDEDEC', color: selected === q.correct ? '#256B39' : '#8C3530' }}>
                      {(selected === q.correct ? '✓ Correcto — ' : '✗ Incorrecto — ') + q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 18 }}>
            <button onClick={() => resetMcq(currentTypeDef.id)} disabled={!MCQ_QUESTIONS.some(q => practice.mcqAnswers[currentTypeDef.id + '_' + q.id] !== undefined)}
              style={{ background: 'none', border: '1px solid #E7EEEC', color: '#516663', fontWeight: 600, fontSize: 13, padding: '11px 20px', borderRadius: 12, cursor: 'pointer' }}>Reiniciar</button>
            <span style={{ fontSize: 12, color: '#9CA8A6' }}>Al repetir, solo cuenta tu primer intento en las estadísticas.</span>
          </div>
        </div>
      )}

      {currentTypeDef && currentTypeDef.kind === 'typed' && (() => {
        const answersMap = practice.typedAnswers[currentTypeDef.id] || {};
        const dataset = getTypedItems(currentTypeDef.id);
        const hasAnswers = dataset.some(it => (answersMap[it.id] || '').trim());
        const checked = !!practice.typedChecked[currentTypeDef.id];
        return (
          <div style={{ ...cardStyle, padding: 26 }}>
            <button onClick={closePractice} style={backBtnStyle}>← Volver a Práctica</button>
            <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 17, color: '#16413C', marginBottom: 16 }}>{currentTypeDef.title}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {dataset.map(it => {
                const val = answersMap[it.id] || '';
                const isCorrect = checked && isTypedCorrect(it, val);
                return (
                  <div key={it.id} style={{ border: '1px solid #EEF3F2', borderRadius: 16, padding: 16 }}>
                    {it.hint && (
                      <span style={{ display: 'inline-block', fontSize: 11, fontWeight: 700, background: '#FFF6DC', color: '#8A6A00', padding: '3px 9px', borderRadius: 8, marginBottom: 8 }}>{it.hint}</span>
                    )}
                    <div style={{ fontSize: 14, color: '#1F2937', lineHeight: 1.7, marginBottom: 10 }}>
                      {currentTypeDef.mode === 'full' ? it.before + '  ' : it.before}
                      <input aria-label={'Respuesta ' + it.id} value={val} onChange={(e) => setTypedValue(currentTypeDef.id, it.id, e.target.value)} disabled={checked}
                        style={{ fontSize: 14, padding: '6px 10px', borderRadius: 8, border: `1.5px solid ${checked ? (isCorrect ? '#3EAE5C' : '#E0605A') : '#D7E4E1'}`, background: checked ? (isCorrect ? '#EAF7EE' : '#FDEDEC') : '#FFFFFF', outline: 'none', minWidth: currentTypeDef.mode === 'full' ? 360 : 110, color: '#1F2937' }} />
                      {it.after}
                    </div>
                    {checked && (
                      <div style={{ marginTop: 8, fontSize: 12.5, fontWeight: 600, color: isCorrect ? '#256B39' : '#8C3530' }}>
                        {isCorrect ? '✓ Correcto' : '✗ Respuesta modelo: ' + it.answers[0]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <button onClick={() => checkTyped(currentTypeDef.id)} disabled={checked || !hasAnswers}
                style={{ background: checked || !hasAnswers ? '#CFEFEA' : TEAL, color: checked || !hasAnswers ? '#3E827A' : 'white', border: 'none', fontWeight: 600, fontSize: 13, padding: '11px 22px', borderRadius: 12, cursor: checked || !hasAnswers ? 'default' : 'pointer' }}>Comprobar</button>
              <button onClick={() => retryTyped(currentTypeDef.id)} style={{ background: 'none', border: '1px solid #E7EEEC', color: '#516663', fontWeight: 600, fontSize: 13, padding: '11px 20px', borderRadius: 12, cursor: 'pointer' }}>Reintentar</button>
            </div>
          </div>
        );
      })()}

      {currentTypeDef && currentTypeDef.kind === 'writing' && (() => {
        const writingText = practice.writingText;
        const wordCount = countWords(writingText);
        const wcInRange = wordCount >= WRITING_MIN && wordCount <= WRITING_MAX;
        const savedWords = countWords(practice.writingSavedText || '');
        const savedInRange = savedWords >= WRITING_MIN && savedWords <= WRITING_MAX;
        const writingSavedMsg = practice.writingSavedAt && practice.writingSavedText ? (savedInRange ? '✓ Guardado — dentro del rango de palabras.' : '✓ Guardado — fuera del rango 140-190, ¡ajusta la extensión!') : '';
        return (
          <div style={{ ...cardStyle, padding: 26 }}>
            <button onClick={closePractice} style={backBtnStyle}>← Volver a Práctica</button>
            <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 17, color: '#16413C', marginBottom: 10 }}>Writing Practice</div>
            <p style={{ fontSize: 13.5, color: '#374151', lineHeight: 1.6, background: '#F4F8F7', borderRadius: 14, padding: '14px 16px', margin: '0 0 16px 0' }}>{WRITING_PROMPT}</p>
            <textarea aria-label="Redacción" value={writingText} onChange={onWritingChange} placeholder="Escribe tu redacción aquí..."
              style={{ width: '100%', minHeight: 220, border: '1px solid #E7EEEC', borderRadius: 14, padding: 16, fontSize: 14, lineHeight: 1.6, resize: 'vertical', outline: 'none', color: '#1F2937' }}></textarea>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: wordCount === 0 ? '#9CA8A6' : wcInRange ? '#256B39' : '#C15353' }}>{wordCount} palabras · objetivo 140–190</span>
              <button onClick={saveWriting} disabled={!writingText.trim()} style={{ opacity: writingText.trim() ? 1 : 0.6, background: TEAL, color: 'white', border: 'none', fontWeight: 600, fontSize: 13, padding: '10px 20px', borderRadius: 12, cursor: 'pointer' }}>Guardar práctica</button>
            </div>
            {writingSavedMsg && (
              <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: savedInRange ? '#256B39' : '#C15353' }}>{writingSavedMsg}</div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
