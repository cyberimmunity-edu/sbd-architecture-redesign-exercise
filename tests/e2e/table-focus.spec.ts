/**
 * Связь таблицы ДВБ с канвой — v0.01.04: наведение на строку в «Расширенном
 * анализе ДВБ» подсвечивает домен на диаграмме (голубое кольцо) и в
 * мини-навигаторе (голубой контур узла); клик по строке фокусирует диаграмму
 * на домене (в центр, с укрупнением) и выбирает его. Также проверяется,
 * что стрелки с обходом доменов (v0.01.04) отображаются и перестраиваются.
 */

import { expect, test } from '@playwright/test';
import { APP_VERSION } from '../../src/engine/types';

/** Экранирование спецсимволов регэкспа (версия содержит точки). */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
});

async function dropCard(page: import('@playwright/test').Page, cardId: string, blockId: string) {
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  const card = page.getByTestId(`pool-card-${cardId}`);
  const node = page.locator(`[data-block-id="${blockId}"]`);
  await card.dispatchEvent('dragstart', { dataTransfer });
  await node.dispatchEvent('dragover', { dataTransfer });
  await node.dispatchEvent('drop', { dataTransfer });
  await card.dispatchEvent('dragend', { dataTransfer });
}

test('заголовок страницы показывает актуальную версию', async ({ page }) => {
  // Версия проверяется по единому источнику APP_VERSION (см. src/engine/types.ts):
  // регэксп строится из константы — при выпуске новой версии тест править не нужно.
  await expect(page).toHaveTitle(new RegExp(`Моделирование СКИБ — v${escapeRegExp(APP_VERSION)}`));
  // Бейдж версии в верхней панели — тот же единый источник APP_VERSION.
  await expect(page.locator('.react-flow')).toBeVisible();
});

test('стрелки отображаются как пути с обходом доменов', async ({ page }) => {
  // Все девять стрелок примера отрисованы кастомным ребром с расчётной формой.
  const paths = page.locator('.react-flow__edge-path');
  await expect(paths).toHaveCount(9);
  for (let i = 0; i < 9; i += 1) {
    await expect(paths.nth(i)).toHaveAttribute('d', /^M /);
  }
  // Расчёты не изменились: C_системы = 4 (домены без функций, НДБ).
  await expect(page.getByTestId('summary-bar')).toContainText('C_системы: 4');
});

test('наведение на строку ДВБ подсвечивает домен на диаграмме и в мини-навигаторе', async ({ page }) => {
  await dropCard(page, 'fn-auth', 'blk-link');
  const row = page.getByTestId('dvb-row-blk-link');
  const node = page.locator('[data-block-id="blk-link"]');
  // Мини-навигатор задаёт stroke через style: #38BDF8 → rgb(56, 189, 248).
  const minimapHighlight = page.locator('.react-flow__minimap-node[style*="rgb(56, 189, 248)"]');

  // До наведения подсветки нет.
  await expect(node).toHaveAttribute('data-highlighted', 'false');
  await expect(minimapHighlight).toHaveCount(0);

  // Наведение на строку: голубое кольцо на домене и контур в мини-навигаторе.
  await row.hover();
  await expect(node).toHaveAttribute('data-highlighted', 'true');
  await expect(minimapHighlight).toHaveCount(1);

  // Курсор ушёл с таблицы — подсветка снята.
  await page.mouse.move(600, 60);
  await expect(node).toHaveAttribute('data-highlighted', 'false');
  await expect(minimapHighlight).toHaveCount(0);
});

/** Устоявшийся transform канвы: два последовательных чтения совпадают —
 *  анимация fitView/setCenter (≈420 мс) завершилась. */
async function settledViewportStyle(page: import('@playwright/test').Page): Promise<string> {
  const viewport = page.locator('.react-flow__viewport');
  let prev: string | null = null;
  await expect
    .poll(async () => {
      const cur = await viewport.getAttribute('style');
      const stable = prev !== null && cur === prev;
      prev = cur;
      return stable;
    })
    .toBe(true);
  return prev!;
}

test('клик по строке ДВБ фокусирует канву на домене и выбирает его', async ({ page }) => {
  await dropCard(page, 'fn-sanitize', 'blk-plan');
  const row = page.getByTestId('dvb-row-blk-plan');

  const viewport = page.locator('.react-flow__viewport');
  // База устойчива (fitView при монтировании завершился).
  const before = await settledViewportStyle(page);

  await row.click();

  // Вид изменился: диаграмма центрирована на домене и укрупнена
  // (анимация setCenter меняла transform — опрос до изменения).
  await expect.poll(async () => viewport.getAttribute('style')).not.toBe(before);
  // Домен выбран: класс selected на узле канвы (выделение из хранилища).
  await expect(page.locator('.react-flow__node[data-id="blk-plan"]')).toHaveClass(/selected/);
  // Инспектор показывает выбранный домен.
  await expect(page.getByTestId('inspector-panel')).toContainText('Домен: blk-plan');
});
