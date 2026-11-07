import { expect, test } from '@playwright/test';
import { AppPage } from './support/app.js';

// Study screens against the real server with the fixture content: Inicio, plan, vocabulary, theory and Logros.
// The data folder is fresh per run, so the tests below run in order on a small, known state.

const daysFromNow = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const API = { 'X-Learnish-Client': '1' };

test.describe.configure({ mode: 'serial' });

test.describe('Study', () => {
  // A fresh profile is sent to /welcome; these tests are about the study screens, so finish the onboarding first.
  test.beforeAll(async ({ request }) => {
    const response = await request.patch('/api/profile', { data: { onboardingDone: true, name: 'Ana' }, headers: { 'X-Learnish-Client': '1' } });
    expect(response.ok()).toBe(true);
  });

  test('Inicio shows the plan from the fixtures and the exam countdown once a date is set', { tag: ['@critical', '@e2e', '@dashboard'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/');

    const plan = page.getByRole('list', { name: 'Tareas de hoy' });
    await expect(plan).toBeVisible();
    expect(await plan.getByRole('listitem').count()).toBeGreaterThanOrEqual(2);
    await expect(page.getByRole('link', { name: 'Empezar el plan de hoy' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Últimos cromos y los siguientes del plan' })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Reading: / })).toBeVisible();

    // No exam date yet: the headline asks for it, and saving one turns it into a countdown.
    const dateField = page.getByLabel('Fecha del examen');
    if (await dateField.isVisible()) {
      await expect(page.getByRole('heading', { level: 1, name: '¿Cuándo es tu examen?' })).toBeVisible();
      await dateField.fill(daysFromNow(200));
      await page.getByRole('button', { name: 'Guardar fecha' }).click();
    }
    await expect(page.getByRole('heading', { level: 1, name: /^Faltan \d+ días\.$/ })).toBeVisible();
  });

  test('the plan page lists the same tasks and can be regenerated', { tag: ['@high', '@e2e', '@plan'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/plan');
    await expect(page.getByRole('heading', { level: 1, name: 'Plan de hoy' })).toBeVisible();
    const items = page.getByRole('list', { name: 'Tareas de hoy' }).getByRole('listitem');
    await expect(items.first()).toBeVisible();
    await page.getByRole('button', { name: 'Regenerar plan' }).click();
    await expect(page.getByRole('button', { name: 'Plan rehecho' })).toBeVisible();
    await expect(items.first()).toBeVisible();
  });

  test('grading a vocabulary card gives XP', { tag: ['@critical', '@e2e', '@flashcards'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/flashcards');
    await page.getByRole('link', { name: /^Estudiar \d+ tarjetas?$/ }).first().click();

    await expect(page.getByText(/^1 de \d+$/)).toBeVisible();
    await expect(page.getByRole('group', { name: '¿Qué tal ha ido?' })).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(page.getByRole('group', { name: '¿Qué tal ha ido?' })).toBeVisible();
    await page.keyboard.press('3');

    await expect(page.getByText(/^2 de \d+$/)).toBeVisible();
    await expect(page.getByLabel(/XP en esta sesión$/)).toHaveAttribute('aria-label', /^[1-9]\d* XP en esta sesión$/);
  });

  test('a vocabulary card has an accessible pronunciation button', { tag: ['@high', '@e2e', '@flashcards', '@v21'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/flashcards');
    await page.getByRole('link', { name: /^Estudiar \d+ tarjetas?$/ }).first().click();
    // The audio itself depends on the voices of the machine; the button must exist either way.
    await expect(page.getByRole('button', { name: 'Escuchar la pronunciación' })).toBeVisible();
    await expect(page.getByText('para escuchar')).toBeVisible();
  });

  test('marking a theory sheet as read', { tag: ['@critical', '@e2e', '@theory'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/theory/grammar-conditionals');
    await expect(page.getByRole('heading', { level: 1, name: 'Condicionales' })).toBeVisible();
    const markRead = page.getByRole('button', { name: 'Marcar como leída' });
    if (await markRead.isVisible()) await markRead.click();
    await expect(page.getByText('Leída', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Hacer el mini-test/ })).toHaveAttribute('href', /mode=minitest/);

    await app.goto('/theory');
    await expect(page.getByRole('heading', { name: 'Gramática B2' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Condicionales/ }).getByText('Leída')).toBeVisible();
  });

  test('Logros shows the level, the album, the badges and the level ladder', { tag: ['@critical', '@e2e', '@achievements'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/achievements');
    await expect(page.getByRole('heading', { level: 1, name: /^Nivel \d+, / })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Álbum' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('navigation', { name: 'Páginas del álbum' })).toBeVisible();
    await expect(page.getByText(/de \d+ cromos/)).toBeVisible();
    await expect(page.getByRole('link', { name: /por conseguir/ }).first()).toBeVisible();

    await page.getByRole('tab', { name: 'Insignias' }).click();
    await expect(page.getByText('de 25 insignias')).toBeVisible();
    await page.getByRole('button', { name: /Insignia 1,/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('tab', { name: 'Niveles' }).click();
    await expect(page.getByRole('list', { name: 'Niveles' }).getByRole('listitem')).toHaveCount(20);
    await expect(page.getByText('Estás aquí')).toBeVisible();
  });

  test('Progreso shows five weekly panels, the answer strip and the readiness card', { tag: ['@critical', '@e2e', '@progress', '@v21'] }, async ({ page, request }) => {
    // Progreso hides everything until there is a first attempt: answer one task through the API.
    const open = await request.post('/api/practice/sessions', { data: { taskId: 'rue-p2-001', mode: 'practice' }, headers: API });
    const { session } = await open.json();
    const answers = ['to', 'since', 'how', 'that', 'any', 'for', 'despite', 'whose'].map((text, i) => ({ questionId: `rue-p2-001.${i + 1}`, response: { text } }));
    expect((await request.post(`/api/practice/sessions/${session.id}/answers`, { data: { answers }, headers: API })).ok()).toBe(true);
    expect((await request.post(`/api/practice/sessions/${session.id}/finish`, { headers: API })).ok()).toBe(true);

    const app = new AppPage(page);
    await app.goto('/progress');
    await expect(page.getByRole('heading', { name: '¿Llegas al examen?' })).toBeVisible();
    await expect(page.getByText('Estimación orientativa', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'Acierto semanal por componente' }).getByRole('listitem')).toHaveCount(5);
    await expect(page.getByRole('application', { name: /^Tira de \d+ respuestas? en primer intento/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /simulacro/i }).first()).toBeVisible();
  });

  test('Inicio and Logros list the three weekly challenges', { tag: ['@high', '@e2e', '@challenges', '@v21'] }, async ({ page }) => {
    const app = new AppPage(page);
    await app.goto('/');
    const home = page.getByRole('region', { name: 'Retos de la semana' });
    await expect(home.getByRole('listitem')).toHaveCount(3);
    await expect(home.getByText(/^(Quedan \d+ días|Queda 1 día|Termina hoy)$/)).toBeVisible();

    await app.goto('/achievements');
    await page.getByRole('tab', { name: 'Retos' }).click();
    await expect(page.getByRole('list', { name: 'Retos de esta semana' }).getByRole('listitem')).toHaveCount(3);
  });

  test('a generated task can be written, played without a sticker or statistics, and deleted', { tag: ['@critical', '@e2e', '@generated', '@v21'] }, async ({ page, request }) => {
    // Generating needs a saved key and the AI consent, even with the simulated Claude (LEARNISH_AI_FAKE=1).
    const key = await request.put('/api/settings/ai/key', { headers: API, data: { apiKey: 'sk-ant-api03-e2e-simulated-key-0000000000' } });
    expect(key.ok()).toBe(true);
    const consent = await request.patch('/api/profile', { headers: API, data: { aiConsent: true } });
    expect(consent.ok()).toBe(true);
    try {
      const summaryBefore = await (await request.get('/api/progress/summary')).json();
      const albumBefore = await (await request.get('/api/album')).json();

      const app = new AppPage(page);
      await app.goto('/practice/generated/new');
      await page.getByRole('radio', { name: /Parte 2 · Cloze abierto/ }).check();
      await page.getByRole('button', { name: 'Generar ejercicio' }).click();
      await expect(page).toHaveURL(/#\/practice\/task\/rue-p2-ai-0001$/, { timeout: 20_000 });

      // Play it through the API (the player UI belongs to another screen): it must give neither a sticker nor a first attempt.
      const open = await request.post('/api/practice/sessions', { data: { taskId: 'rue-p2-ai-0001', mode: 'practice' }, headers: API });
      expect(open.ok()).toBe(true);
      const { session } = await open.json();
      const answers = Array.from({ length: 8 }, (_, i) => ({ questionId: `rue-p2-ai-0001.${i + 1}`, response: { text: 'to' } }));
      expect((await request.post(`/api/practice/sessions/${session.id}/answers`, { data: { answers }, headers: API })).ok()).toBe(true);
      const done = await (await request.post(`/api/practice/sessions/${session.id}/finish`, { headers: API })).json();
      expect(done.rewards.sticker).toBeNull();

      const summaryAfter = await (await request.get('/api/progress/summary')).json();
      const albumAfter = await (await request.get('/api/album')).json();
      expect(summaryAfter.totals.firstAttempts).toBe(summaryBefore.totals.firstAttempts);
      expect(albumAfter.obtained).toBe(albumBefore.obtained);

      await app.goto('/practice/generated');
      const card = page.getByRole('article').filter({ hasText: 'Generado por IA · sin revisar' }).first();
      await expect(card).toBeVisible();
      await card.getByRole('button', { name: /^Borrar/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Borrar ejercicio' }).click();
      await expect(page.getByText('Aún no has generado ejercicios')).toBeVisible();
    } finally {
      // Leaves the shared database as the other specs expect it: no key, no consent.
      await request.delete('/api/settings/ai/key', { headers: API });
      await request.patch('/api/profile', { headers: API, data: { aiConsent: false } });
    }
  });
});
