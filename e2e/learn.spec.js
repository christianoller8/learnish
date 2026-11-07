/* global window -- used inside page.addInitScript, which runs in the browser */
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
    // The section's h2 is always there; the h3 belongs to the model paper, which only shows once it is unlocked.
    await expect(page.getByRole('heading', { name: 'Texto modelo', level: 3 })).toBeVisible();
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

// ---------------------------------------------------------------------------------------------------------
// v2.1 flows (@v21). The AI ones use the simulated Claude of LEARNISH_AI_FAKE=1: nothing reaches Anthropic.
// ---------------------------------------------------------------------------------------------------------

/** Saves a key and the AI consent so the simulated Claude can answer. */
async function enableAi(request) {
  const key = await request.put('/api/settings/ai/key', { headers: API_HEADERS, data: { apiKey: 'sk-ant-api03-e2e-simulated-key-0000000000' } });
  expect(key.ok()).toBeTruthy();
  const consent = await request.patch('/api/profile', { headers: API_HEADERS, data: { aiConsent: true } });
  expect(consent.ok()).toBeTruthy();
}

/** Leaves the shared database as the other specs expect it: no key, no consent. */
async function disableAi(request) {
  await request.delete('/api/settings/ai/key', { headers: API_HEADERS });
  await request.patch('/api/profile', { headers: API_HEADERS, data: { aiConsent: false } });
}

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

test.describe('v2.1 learning flows', () => {
  test.afterAll(async ({ request }) => disableAi(request));

  test('reading evidence: Part 5 shows no underline before answering and underlines the evidence once graded', { tag: ['@v21', '@e2e', '@evidence', '@R8'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/practice/task/rue-p5-001');
    await expect(page.getByRole('heading', { name: 'From accountant to baker' })).toBeVisible();
    await expect(page.locator('mark')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ver en el texto' })).toHaveCount(0);

    // Question 1: the right option (A) is graded at once and its sentence is underlined and highlighted.
    await page.getByRole('radiogroup', { name: 'Opciones de la pregunta 1' }).getByRole('radio').first().click();
    await expect(page.getByText('Correcto.')).toBeVisible();
    await expect(page.locator('mark[data-evidence-current]')).toHaveText('She trained as an accountant');
    await expect(page.getByRole('button', { name: 'Ver en el texto' })).toHaveCount(1);

    // Question 2: its quote is added, and the highlight follows the question.
    await page.getByRole('radiogroup', { name: 'Opciones de la pregunta 2' }).getByRole('radio').nth(1).click();
    await expect(page.locator('mark')).toHaveCount(2);
    await expect(page.locator('mark[data-evidence-current]')).toHaveText('it was the only part of the week she truly enjoyed');
  });

  test('explain this error: a miss gets three parts from the simulated Claude and the second time comes from the cache', { tag: ['@v21', '@e2e', '@ai', '@R10'] }, async ({ page, request }) => {
    await enableAi(request);
    const app = new AppPage(page);
    await app.goto('/practice/task/rue-p5-001');
    const calls = [];
    page.on('request', (req) => req.url().endsWith('/explanation') && calls.push(req.url()));

    // Question 3 has the answer B: pick A and miss it.
    await page.getByRole('button', { name: /^Pregunta 3/ }).click();
    await page.getByRole('radiogroup', { name: 'Opciones de la pregunta 3' }).getByRole('radio').first().click();
    await expect(page.getByText('No es esa.')).toBeVisible();

    const responsePromise = page.waitForResponse((r) => r.url().endsWith('/explanation') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Explícame este error' }).click();
    const first = await (await responsePromise).json();
    await expect(page.getByText('Por qué tu respuesta no encaja')).toBeVisible();
    await expect(page.getByText('Por qué la correcta sí')).toBeVisible();
    await expect(page.getByText('Truco para recordarlo')).toBeVisible();
    await expect(page.getByText('Explicación generada por IA')).toBeVisible();
    expect(first.explanation.cached).toBe(false);

    // Moving to another question and back keeps it without asking again; so does asking the server once more.
    await page.getByRole('button', { name: /^Pregunta 1/ }).click();
    await page.getByRole('button', { name: /^Pregunta 3/ }).click();
    await expect(page.getByText('Truco para recordarlo')).toBeVisible();
    expect(calls).toHaveLength(1);
    const again = await request.post(`/api/practice/attempts/${first.explanation.attemptId}/explanation`, { headers: API_HEADERS });
    expect((await again.json()).explanation.cached).toBe(true);
  });

  test('bottom sheet: at 375 px a Part 1 gap opens a sheet and is answered from it', { tag: ['@v21', '@e2e', '@mobile', '@R13'] }, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const app = new AppPage(page);
    await app.goto('/practice/task/rue-p1-001');
    await expect(page.getByRole('complementary', { name: 'Hueco actual' })).toHaveCount(0);

    await page.getByRole('button', { name: /^Hueco 1/ }).click();
    const sheet = page.getByRole('dialog', { name: /^Hueco 1 de 8/ });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('radio').first().click();
    await expect(sheet.getByText('Correcto.')).toBeVisible();

    await sheet.getByRole('button', { name: 'Siguiente hueco' }).click();
    await expect(page.getByRole('dialog', { name: /^Hueco 2 de 8/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Hueco 2/ })).toBeFocused();
  });

  test.describe('Speaking with a fake microphone and no speech recognition', () => {
    // playwright.config.js starts Edge with a synthetic audio device; this grants the permission so the recorder
    // really starts without a prompt.
    test.use({ permissions: ['microphone'] });

    test('manual transcript and simulated feedback with the fixed Pronunciation row', { tag: ['@v21', '@e2e', '@speaking', '@ai', '@R19'] }, async ({ page, request }) => {
      await enableAi(request);
      // No SpeechRecognition API: the manual mode is the way to a transcript.
      await page.addInitScript(() => {
        Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
        Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
      });
      const app = new AppPage(page);
      await app.goto('/speaking/task/speaking-p2-001');
      await page.getByRole('button', { name: 'Empezar la parte' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText(/La transcripción automática no está disponible/)).toBeVisible();

      // Two takes, each one a few moments long.
      for (const last of [false, true]) {
        await page.getByRole('button', { name: 'Empezar a grabar' }).click();
        await expect(page.getByText('Grabando…')).toBeVisible();
        // Let the recorder run until the phase countdown has ticked (state, not a fixed wait).
        const timer = page.getByRole('timer');
        const before = await timer.getAttribute('aria-label');
        await expect(timer).not.toHaveAttribute('aria-label', before ?? '');
        await page.getByRole('button', { name: 'Parar' }).click();
        await expect(page.getByText('Toma terminada')).toBeVisible();
        await page.getByRole('button', { name: last ? 'Terminar la parte' : 'Siguiente' }).click();
      }

      // Review: the learner types what they said; Claude needs at least 20 words in total.
      await expect(page.getByRole('heading', { name: 'Escúchate' })).toBeVisible();
      const boxes = page.getByLabel('Escribe lo que has dicho');
      await expect(boxes).toHaveCount(2);
      await boxes.first().fill(`Both pictures show people outdoors ${words(24)}`);
      await page.getByRole('button', { name: 'Guardar transcripción' }).first().click();
      await expect(page.getByLabel(/^Transcripción/)).toHaveCount(1);

      await page.getByRole('button', { name: 'Feedback con IA' }).click();
      await expect(page.getByText('Grammar and Vocabulary').first()).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole('heading', { name: 'Pronunciation', exact: true })).toBeVisible();
      await expect(page.getByText(/^Pronunciation: no se evalúa a partir de un texto/)).toBeVisible();
    });

    test.describe('speech consent dialog with a fake SpeechRecognition', () => {
      const profileSpeechConsent = async (request) => (await (await request.get('/api/profile')).json()).speechConsent;
      // A recognition double that counts how many times the browser was asked to listen and to stop.
      const isRecordingUpload = (response) => response.url().includes('/api/speaking/recordings') && response.request().method() === 'POST';
      const installFakeRecognition = (page) =>
        page.addInitScript(() => {
          window.__recognitionStarts = 0;
          window.__recognitionStops = 0;
          class FakeRecognition {
            start() {
              window.__recognitionStarts += 1;
            }
            stop() {
              window.__recognitionStops += 1;
              setTimeout(() => this.onend?.(), 0);
            }
            abort() {
              window.__recognitionStops += 1;
            }
          }
          window.SpeechRecognition = FakeRecognition;
          window.webkitSpeechRecognition = FakeRecognition;
        });

      test.beforeEach(async ({ request }) => {
        const reset = await request.patch('/api/profile', { headers: API_HEADERS, data: { speechConsent: false } });
        expect(reset.ok()).toBeTruthy();
      });
      test.afterAll(async ({ request }) => {
        await request.patch('/api/profile', { headers: API_HEADERS, data: { speechConsent: false } });
      });

      test('"Ahora no" keeps the recognition off and does not store speechConsent', { tag: ['@v21', '@e2e', '@speaking', '@R19'] }, async ({ page, request }) => {
        await installFakeRecognition(page);
        const app = new AppPage(page);
        await app.goto('/speaking/task/speaking-p2-001');
        await page.getByRole('button', { name: 'Empezar la parte' }).click();
        const dialog = page.getByRole('dialog', { name: '¿Transcribir lo que dices?' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Ahora no' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByText(/La transcripción automática no está disponible/)).toBeVisible();

        await page.getByRole('button', { name: 'Empezar a grabar' }).click();
        await expect(page.getByText('Grabando…')).toBeVisible();
        const upload = page.waitForResponse(isRecordingUpload);
        await page.getByRole('button', { name: 'Parar' }).click();
        await expect(page.getByText('Toma terminada')).toBeVisible();
        expect((await upload).ok()).toBeTruthy(); // nothing may still be in flight when the test ends
        expect(await page.evaluate(() => window.__recognitionStarts)).toBe(0);
        expect(await profileSpeechConsent(request)).toBe(false);
      });

      test('accepting stores speechConsent and starts the recognition with the take', { tag: ['@v21', '@e2e', '@speaking', '@R19'] }, async ({ page, request }) => {
        await installFakeRecognition(page);
        const app = new AppPage(page);
        await app.goto('/speaking/task/speaking-p2-001');
        await page.getByRole('button', { name: 'Empezar la parte' }).click();
        await page.getByRole('dialog', { name: '¿Transcribir lo que dices?' }).getByRole('button', { name: 'Activar la transcripción' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect.poll(() => profileSpeechConsent(request)).toBe(true);

        await page.getByRole('button', { name: 'Empezar a grabar' }).click();
        await expect(page.getByText('Grabando…')).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.__recognitionStarts)).toBeGreaterThan(0);
        const upload = page.waitForResponse(isRecordingUpload);
        await page.getByRole('button', { name: 'Parar' }).click();
        await expect(page.getByText('Toma terminada')).toBeVisible();
        expect((await upload).ok()).toBeTruthy(); // nothing may still be in flight when the test ends
        expect(await page.evaluate(() => window.__recognitionStops)).toBeGreaterThan(0);
      });
    });
  });

  test('writing history: two deliveries of the same task give two points and the difference', { tag: ['@v21', '@e2e', '@writing', '@R6'] }, async ({ page }) => {
    test.setTimeout(120_000); // two full deliveries
    const app = new AppPage(page);
    const essay = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ');
    const deliver = async (score) => {
      await expect(page.getByLabel('Tu texto')).toBeVisible();
      await page.getByLabel('Tu texto').fill(essay);
      await expect(page.getByText('150 palabras, dentro del rango')).toBeVisible();
      await page.getByRole('button', { name: 'Entregar' }).click();
      await expect(page).toHaveURL(/#\/writing\/submission\/\d+$/);
      await dismissLevelUp(page);
      for (const name of ['Content', 'Communicative Achievement', 'Organisation', 'Language']) {
        await page.getByRole('radiogroup', { name: `Puntuación de ${name}` }).getByRole('radio', { name: String(score) }).click();
      }
      await page.getByRole('button', { name: 'Guardar autoevaluación' }).click();
      await expect(page.getByRole('heading', { name: 'Texto modelo', level: 2 })).toBeVisible();
      await expect(page.getByText('Por qué funciona')).toBeVisible({ timeout: 10_000 });
    };

    await app.goto('/writing/task/writing-p2-001');
    await deliver(3);
    await page.getByRole('link', { name: 'Escribirlo de nuevo' }).click();
    await deliver(5);

    await page.getByRole('link', { name: 'Ver el historial de esta tarea' }).click();
    await expect(page).toHaveURL(/#\/writing\/task\/writing-p2-001\/history$/);
    await expect(page.getByRole('img', { name: /Evolución de la nota de 0 a 20/ })).toBeVisible();
    await expect(page.getByText(/de 12 a 20 en 2 entregas \(\+8 desde la primera\)/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver como tabla' }).click();
    await expect(page.getByRole('table', { name: 'Notas por entrega' }).getByRole('row')).toHaveCount(3);

    // The task list links to it with the number of deliveries.
    await app.goto('/writing');
    await expect(page.getByRole('link', { name: /^Historial \(2\)/ })).toBeVisible();
  });
});
