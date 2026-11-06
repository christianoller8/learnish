import { expect, test } from '@playwright/test';
import { AppPage } from './support/app.js';

// Learning flows against the real server and the fixture content: practice, Writing and a mock exam paper.
// The tests share one database (serial), so what an earlier test did (XP, stickers) is part of the later ones.
test.describe.configure({ mode: 'serial' });

const API_HEADERS = { 'X-Learnish-Client': '1' };

test.beforeAll(async ({ request }) => {
  // The database may hold what an earlier run left: close any exam in progress so the exam test starts clean.
  const open = await request.get('/api/exam-sessions?status=in_progress');
  for (const session of (await open.json()).items ?? []) await request.post(`/api/exam-sessions/${session.id}/abandon`, { headers: API_HEADERS });

  // Skip the first-launch screen and keep celebrations quiet: animations reduced, no confetti.
  const response = await request.patch('/api/profile', { headers: API_HEADERS, data: { onboardingDone: true, name: 'E2E', motion: 'reduce', confetti: false } });
  expect(response.ok()).toBeTruthy();
});

/** Closes the level-up dialog if the celebration queue opens it (it arrives a moment after the XP). */
async function dismissLevelUp(page, wait = 2500) {
  const keepGoing = page.getByRole('button', { name: 'Seguir', exact: true });
  try {
    await keepGoing.waitFor({ state: 'visible', timeout: wait });
    await keepGoing.click();
    await expect(keepGoing).toBeHidden();
  } catch {
    // No level-up this time.
  }
}

test.describe('Learning flows', () => {
  test('practice: an Open Cloze task is answered, checked, graded and finished with XP', { tag: ['@critical', '@e2e', '@practice'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/practice?paper=rue');

    // The catalogue shows Part 2 as an album page whose task is a numbered sticker (or slot, if not done yet).
    await expect(page.getByRole('heading', { name: /Part 2/ })).toBeVisible();
    await page.getByRole('link', { name: /Cromo 2,/ }).click();
    await expect(page).toHaveURL(/#\/practice\/task\/rue-p2-001$/);

    // Seven of the eight gaps right, the last one wrong: "Comprobar" sends all of them at once.
    const answers = ['to', 'since', 'how', 'that', 'any', 'for', 'despite', 'who'];
    for (const [index, word] of answers.entries()) await page.getByLabel(`Hueco ${index + 1}`).fill(word);
    await page.getByRole('button', { name: 'Comprobar' }).click();

    // Graded: the gaps keep their number; the last one shows the fix and the "mine is valid" and report actions.
    await page.getByRole('button', { name: 'Pregunta 8, incorrecta' }).click();
    await expect(page.getByText('No es esa.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar mi respuesta como válida' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reportar error' })).toBeVisible();

    await page.getByRole('button', { name: 'Ver resultados' }).click();
    await expect(page.getByRole('heading', { name: 'Set completado' })).toBeVisible();
    await expect(page.getByText(/de 8 puntos/)).toBeVisible();
    // The XP of the task is itemised in the results.
    await expect(page.getByRole('heading', { name: /XP en esta tarea/ })).toBeVisible();
    await dismissLevelUp(page);

    // The failed question can be reviewed at once, and the task is a finished sticker of its page.
    await expect(page.getByRole('heading', { name: '1 fallo' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Repasar 1 fallo/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver a Práctica' })).toBeVisible();
  });

  test('writing: the essay is written, handed in, self-assessed and compared with the model', { tag: ['@critical', '@e2e', '@writing'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/writing');
    await page.getByRole('link', { name: /Should cities have fewer cars/ }).click();
    await expect(page).toHaveURL(/#\/writing\/task\/writing-p1-001$/);
    await expect(page.getByText('Write about:')).toBeVisible();

    // The editor has no spell checker and counts words against 140-190.
    const editor = page.getByLabel('Tu texto');
    await expect(editor).toHaveAttribute('spellcheck', 'false');
    await editor.fill('Too short for the exam');
    await expect(page.getByText('5 palabras, faltan 135')).toBeVisible();
    const essay = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ');
    await editor.fill(essay);
    await expect(page.getByText('150 palabras, dentro del rango')).toBeVisible();

    // Autosave: the draft is saved a few seconds after typing.
    await expect(page.getByText(/Guardado/)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Entregar' }).click();
    await expect(page).toHaveURL(/#\/writing\/submission\/\d+$/);
    await expect(page.getByRole('heading', { name: 'Autoevaluación' })).toBeVisible();
    await dismissLevelUp(page);

    // Four criteria, 0-5 each; the model unlocks with the saved self assessment.
    for (const name of ['Content', 'Communicative Achievement', 'Organisation', 'Language']) {
      await page.getByRole('radiogroup', { name: `Puntuación de ${name}` }).getByRole('radio', { name: '4' }).click();
    }
    await page.getByRole('button', { name: 'Guardar autoevaluación' }).click();
    await expect(page.getByRole('heading', { name: 'Texto modelo' })).toBeVisible();
    await expect(page.getByText('Por qué funciona')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Tu texto', { exact: true }).first()).toBeVisible();
    // Without a key saved, the AI feedback panel points to Settings.
    await expect(page.getByText('Falta tu clave de Anthropic')).toBeVisible();
  });

  test('mock exam: start, run the Reading and Use of English paper, hand it in and see its result', { tag: ['@critical', '@e2e', '@exams'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/exams');
    await expect(page.getByRole('heading', { name: 'Simulacro completo 1' })).toBeVisible();
    await page.getByRole('button', { name: 'Empezar' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('radio', { name: /Modo examen/ })).toBeChecked();
    await dialog.getByRole('button', { name: 'Empezar' }).click();

    // Papers go in order; the first is introduced before the clock starts.
    await expect(page).toHaveURL(/#\/exams\/session\/\d+$/);
    await expect(page.getByRole('heading', { name: 'Reading and Use of English' })).toBeVisible();
    await expect(page.getByText('75 minutos')).toBeVisible();
    await page.getByRole('button', { name: 'Empezar el paper' }).click();

    // The countdown runs and there is no feedback while answering.
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.getByRole('timer')).toHaveAccessibleName(/Tiempo del paper: 1:14:/);
    const group = page.getByRole('radiogroup', { name: /Opciones del hueco 1/ });
    await group.getByRole('radio').first().click();
    await expect(page.getByText('Correcto.')).toHaveCount(0);
    await expect(page.getByText('No es esa.')).toHaveCount(0);

    // Handing in asks first and says what is left.
    await page.getByRole('button', { name: 'Entregar paper' }).first().click();
    const confirm = page.getByRole('dialog');
    await expect(confirm.getByText(/sin responder/)).toBeVisible();
    await confirm.getByRole('button', { name: 'Entregar paper' }).click();

    await expect(page.getByText('Paper entregado')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reading and Use of English' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Siguiente paper: Writing' })).toBeVisible();
  });
});
