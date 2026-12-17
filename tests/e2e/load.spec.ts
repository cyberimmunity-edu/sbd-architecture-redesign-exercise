/**
 * E2E-сценарии Э-01 и Э-03/Э-04 — старт и пример 1 «Автономный коммунальный
 * робот», размещение и возврат карточки (раздел 11.3 ТЗ, числа 14.4 v0.01.01).
 * В канве узлов на 1 больше доменов: рамка периметра — тоже узел React Flow.
 */

import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Чистый сеанс для каждого сценария.
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('demo-project')).toBeVisible();
});

async function loadRobot(page: import('@playwright/test').Page) {
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  // 4 внутренних домена + 3 внешние системы (смежные + среда) + рамка периметра.
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
}

test('Э-01: старт и пример 1 — 4 внутренних домена, 3 внешние системы, 7 карточек, C_системы = 4, цели красные', async ({
  page,
}) => {
  await loadRobot(page);
  await expect(page.getByTestId(/^pool-card-/)).toHaveCount(7);

  const summary = page.getByTestId('summary-bar');
  await expect(summary).toContainText('C_системы: 4'); // 4 внутренних домена по ceil(C_блока × 0.1)
  await expect(summary).toContainText('домены: 4');
  await expect(summary).toContainText('внешние системы: 3');
  await expect(summary).toContainText('размещено 0 из 7 функций');
  await expect(summary).toContainText('покрыто целей: 0 из 5');
  await expect(summary).toContainText('Обязательные цели не покрыты');

  // Все 5 целей красные (крест — признак-дублёр раздела 5.3); цели — в левой панели.
  await expect(page.locator('[data-testid="goals-panel"] .lucide-x')).toHaveCount(5);
  // Все внутренние домены НДБ — полупрозрачная красная заливка (3.5 v0.01.01).
  const perc = page.locator('[data-block-id="blk-perc"]');
  await expect(perc).toContainText('НДБ');
  await expect(perc).toContainText('C_домена = 1');
});

test('Э-03: размещение fn-auth в blk-link — C_домена 1 → 120, C_системы 4 → 123, домен становится ДДБПЦД', async ({
  page,
}) => {
  await loadRobot(page);
  const linkNode = page.locator('[data-block-id="blk-link"]');
  await expect(linkNode).toContainText('C_домена = 1');

  // HTML5 drag and drop карточки из пула в домен (Ф-8).
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  const card = page.getByTestId('pool-card-fn-auth');
  await card.dispatchEvent('dragstart', { dataTransfer });
  await linkNode.dispatchEvent('dragover', { dataTransfer });
  await linkNode.dispatchEvent('drop', { dataTransfer });
  await card.dispatchEvent('dragend', { dataTransfer });

  // ДДБПЦД: 2 × 3 × M(E=4 → 2) × 10 = 120.
  await expect(linkNode).toContainText('C_домена = 120');
  await expect(linkNode).toContainText('ДДБПЦД');
  // perc 1 + plan 1 + drive 1 + link 120 = 123.
  const summary = page.getByTestId('summary-bar');
  await expect(summary).toContainText('C_системы: 123');
  await expect(summary).toContainText('размещено 1 из 7 функций');
  // НДБ: 1 — в сводке.
  await expect(summary).toContainText('НДБ: 3 ×0.1');
  await expect(summary).toContainText('ДДБПЦД: 1 ×10');
});

test('Э-04: возврат карточки кнопкой «Убрать» — C_домена возвращается к 1, домен снова НДБ', async ({
  page,
}) => {
  await loadRobot(page);
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  const card = page.getByTestId('pool-card-fn-auth');
  const linkNode = page.locator('[data-block-id="blk-link"]');
  await card.dispatchEvent('dragstart', { dataTransfer });
  await linkNode.dispatchEvent('dragover', { dataTransfer });
  await linkNode.dispatchEvent('drop', { dataTransfer });
  await card.dispatchEvent('dragend', { dataTransfer });
  await expect(linkNode).toContainText('C_домена = 120');

  await linkNode.locator('[data-card-id="fn-auth"]').getByTitle('Убрать').click();
  await expect(linkNode).toContainText('C_домена = 1');
  await expect(linkNode).toContainText('НДБ');
  await expect(page.getByTestId('summary-bar')).toContainText('C_системы: 4');
  await expect(page.getByTestId('pool-card-fn-auth')).toContainText('свободна');
});

test('Пример 3 (v0.03.02e, раунд 6): повторная оптимизация — размещения 10/10, C_системы = 583, обе проверки без замечаний', async ({
  page,
}) => {
  await page.getByTestId('demo-project').click();
  // Три контрольных комплекта в меню «Примеры».
  await expect(page.getByTestId('demo-robot')).toBeVisible();
  await expect(page.getByTestId('demo-vessel')).toBeVisible();
  await page.getByTestId('demo-vessel-optimized').click();

  // 15 внутренних доменов (10 исходных + контроль команд + исполнитель
  // движения + торможение + контроль подлинности команд + подпись) + 3 внешние
  // системы (смежные + среда) + рамка периметра + 4 рамки ЛГ.
  await expect(page.locator('.react-flow__node')).toHaveCount(23);

  const summary = page.getByTestId('summary-bar');
  await expect(summary).toContainText('C_системы: 583'); // 943 → 583: раунд 6, доработки советчика
  await expect(summary).toContainText('домены: 15');
  await expect(summary).toContainText('внешние системы: 3');
  await expect(summary).toContainText('размещено 10 из 10 функций');
  // Готовое решение (v0.03.02e, раунд 6): пул показывает все 10 функций, свободных нет.
  await expect(page.getByTestId(/^pool-card-/)).toHaveCount(10);
  await expect(page.locator('[data-testid^="pool-card-"]', { hasText: 'свободна' })).toHaveCount(0);
  await expect(page.getByTestId('pool-card-fn-thruster-power')).toContainText('12. Исполнительный контур движения');
  await expect(page.getByTestId('pool-card-fn-brake')).toContainText('13. Контроль экстренного торможения');
  await expect(page.getByTestId('pool-card-fn-cmd-auth')).toContainText('14. Контроль подлинности команд');
  await expect(page.getByTestId('pool-card-fn-sign')).toContainText('15. Подпись исходящих данных');

  // Переработка ДАП: посредники forceTrusted удалены, доверенные сенсоры и
  // исполнители разбиений на канве.
  await expect(page.getByTestId('rf__node-blk-avoid-exec')).toBeVisible();
  await expect(page.getByTestId('rf__node-blk-brake')).toBeVisible();
  await expect(page.getByTestId('rf__node-blk-radio-exec')).toBeVisible();
  await expect(page.getByTestId('rf__node-blk-cmd-exec')).toBeVisible();
  await expect(page.getByTestId('rf__node-blk-sign')).toBeVisible();

  // Валидация ДАП («Проверить»): раунд 6 — калибровка чиста и W-013 нет,
  // ошибок и предупреждений нет вовсе → UI показывает toast, панели нет.
  await page.getByTestId('check-diagram').click();
  await expect(
    page.getByText('Проверка диаграммы: ошибок и предупреждений нет').first(),
  ).toBeVisible();
  await expect(page.getByTestId('validation-panel')).toHaveCount(0);

  // Режим ДП: четыре ДП покрывают каждое взаимодействие ДАП; «Проверить ДП»
  // — без расхождений (П-3) и без W-008 (полное покрытие доменов).
  await page.getByTestId('mode-sequence').click();
  await expect(page.getByTestId('seq-left-panel')).toBeVisible();
  await expect(page.getByTestId('seq-item-seq-1')).toBeVisible();
  await expect(page.getByTestId('seq-item-seq-2')).toBeVisible();
  await expect(page.getByTestId('seq-item-seq-3')).toBeVisible();
  await expect(page.getByTestId('seq-item-seq-4')).toBeVisible();
  await page.getByTestId('seq-check').click();
  await expect(page.getByTestId('seq-validation-clean')).toBeVisible();
  await expect(page.getByTestId('seq-validation-table')).toHaveCount(0); // ошибок E- нет
});
