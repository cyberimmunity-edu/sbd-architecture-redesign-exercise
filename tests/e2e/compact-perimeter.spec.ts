/**
 * E2E-тест команды «Уплотнить» (v0.03.02i, спецификация 011, AC-1/AC-2).
 *
 * Стенд — разреженная фикстура tests/fixtures/compact/sparse-state.yaml:
 * развёрнутая семья lg-a (blk-a1 + blk-a2 вплотную), свободный ДБ blk-u1
 * далеко внизу (пустота), blk-w1 далеко справа (пустота), внешняя система
 * слева (статичное препятствие). Ожидаемое уплотнение:
 *   - blk-u1 подтягивается под семью (низ рамки + LG_LAYOUT_GAP),
 *   - blk-w1 подтягивается влево к зазору COLUMN_GAP,
 *   - внешняя система и члены семьи не двигаются.
 *
 * Проверки:
 *  - кнопка «Уплотнить» доступна на канве и работает БЕЗ свёрнутых ЛГ;
 *  - уплотнение — одна операция истории: Ctrl+Z возвращает прежние позиции
 *    одним шагом (AC-1);
 *  - повторный вызов на плотном периметре не пишет историю (AC-2): после
 *    второго (холостого) уплотнения Ctrl+Z возвращает именно исходный вид;
 *  - внешний тест на «нет изменений» — тост «уже плотный» вместо операции.
 *
 * Позиции читаются по экранным прямоугольникам (boundingBox) узлов канвы:
 * все узлы подвергнуты одному преобразованию канвы, отношения сохраняются.
 */

import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SPARSE_STATE = resolve(__dirname, '../fixtures/compact/sparse-state.yaml');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('demo-project')).toBeVisible();
  await page.getByTestId('file-state').setInputFiles(SPARSE_STATE);
  const confirm = page.getByRole('button', { name: 'Продолжить' });
  await confirm.click({ timeout: 3000 }).catch(() => {
    // пустой проект — замена без подтверждения
  });
  // 4 внутренних ДБ + 1 внешняя система + рамка периметра + рамка ЛГ.
  await expect(page.locator('.react-flow__node')).toHaveCount(7, { timeout: 15000 });
  // Панель валидации после загрузки (цели не покрыты) закрывается — не мешает.
  const close = page.getByRole('button', { name: 'Закрыть' });
  await close.click({ timeout: 2000 }).catch(() => {});
});

test('«Уплотнить» стягивает пустоты и отменяется одним Ctrl+Z (AC-1)', async ({ page }) => {
  const loose = page.getByTestId('rf__node-blk-u1');
  const right = page.getByTestId('rf__node-blk-w1');
  await expect(loose).toBeVisible();
  const beforeLoose = await loose.boundingBox();
  const beforeRight = await right.boundingBox();
  expect(beforeLoose).not.toBeNull();
  expect(beforeRight).not.toBeNull();

  await page.getByTestId('compact-perimeter').click();
  await expect(page.getByText('Периметр уплотнён').first()).toBeVisible();

  // Свободные ДБ стянуты вверх/влево: координаты уменьшились.
  const afterLoose = await loose.boundingBox();
  const afterRight = await right.boundingBox();
  expect(afterLoose!.y).toBeLessThan(beforeLoose!.y);
  expect(afterRight!.x).toBeLessThan(beforeRight!.x);

  // Одна операция истории: Ctrl+Z возвращает исходный вид целиком.
  await page.keyboard.press('Control+z');
  const undoneLoose = await loose.boundingBox();
  const undoneRight = await right.boundingBox();
  expect(undoneLoose!.y).toBeCloseTo(beforeLoose!.y, 0);
  expect(undoneRight!.x).toBeCloseTo(beforeRight!.x, 0);
});

test('повторное уплотнение плотного периметра не пишет историю (AC-2)', async ({ page }) => {
  const loose = page.getByTestId('rf__node-blk-u1');
  const before = await loose.boundingBox();
  expect(before).not.toBeNull();

  await page.getByTestId('compact-perimeter').click();
  await expect(page.getByText('Периметр уплотнён').first()).toBeVisible();
  // Плотный периметр: холостой вызов — только сообщение, история не растёт.
  await page.getByTestId('compact-perimeter').click();
  await expect(page.getByText('Периметр уже плотный').first()).toBeVisible();

  // Ctrl+Z отменяет ровно одно действие (первое уплотнение): позиции
  // возвращаются к исходным. Если бы холостой вызов писал историю,
  // этот Ctrl+Z вернул бы уплотнённый вид, а не исходный.
  await page.keyboard.press('Control+z');
  const undone = await loose.boundingBox();
  expect(undone!.y).toBeCloseTo(before!.y, 0);
});
