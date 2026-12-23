/**
 * Создание элементов модели из канвы — спецификация 014, Issue #27 (v0.03.02k).
 * Компактный Add-контрол «+» в канвовой панели top-left открывает меню
 * (Домен / Внешняя система / ЛГ); переиспользуются существующие команды
 * создания (addDomain/addExternalDomain/GroupDialog), панельный путь
 * сохраняется, создание — одна операция истории (undo/redo).
 *
 * T-E-01…T-E-06 по тест-плану .specify/specs/014-canvas-model-element-creation/.
 * Acceptance-first: тесты написаны до реализации (К-02).
 */

import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  // 4 внутренних домена + 3 внешние системы (смежные + среда) + рамка
  // периметра + рамка ЛГ (v0.02.03).
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
});

async function canvasTransform(page: import('@playwright/test').Page): Promise<string> {
  return (await page.locator('.react-flow__viewport').getAttribute('style')) ?? '';
}

test('T-E-01 (спецификация 014, Issue #27): из канвы создаются домен, внешняя система и ЛГ', async ({
  page,
}) => {
  // Домен: узел появляется на канве без перехода в панель создания.
  await page.getByTestId('canvas-add').click();
  await page.getByTestId('canvas-add-domain').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(10);
  // Внешняя система: узел за правой границей периметра (конвенция тулбара).
  await page.getByTestId('canvas-add').click();
  await page.getByTestId('canvas-add-external').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(11);
  // ЛГ: открывается существующий диалог ЛГ; пустая ЛГ допустима (Ф-70).
  await page.getByTestId('canvas-add').click();
  await page.getByTestId('canvas-add-lg').click();
  const name = page.getByTestId('lg-name-input');
  await expect(name).toBeVisible();
  await name.fill('ЛГ из канвы');
  await page.getByTestId('lg-apply').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(12);
});

test('T-E-02: один Add-контрол; типы показываются только в меню; в режиме ДП контроля нет', async ({
  page,
}) => {
  await expect(page.getByTestId('canvas-add')).toHaveCount(1);
  // До открытия меню пункты типов отсутствуют (типы не выведены постоянными
  // кнопками на канву — AC-2).
  await expect(page.getByTestId('canvas-add-domain')).toHaveCount(0);
  await expect(page.getByTestId('canvas-add-external')).toHaveCount(0);
  await expect(page.getByTestId('canvas-add-lg')).toHaveCount(0);
  await page.getByTestId('canvas-add').click();
  await expect(page.getByTestId('canvas-add-domain')).toBeVisible();
  await expect(page.getByTestId('canvas-add-external')).toBeVisible();
  await expect(page.getByTestId('canvas-add-lg')).toBeVisible();
  await page.keyboard.press('Escape');
  // Режим «Диаграммы последовательности»: канва ДАП заменяется — контрола нет
  // (ФТ-7), кнопки создания тулбара отключены (5.1, существующее поведение).
  await page.getByTestId('mode-sequence').click();
  await expect(page.getByTestId('canvas-add')).toHaveCount(0);
  await page.getByTestId('mode-architecture').click();
  await expect(page.getByTestId('canvas-add')).toHaveCount(1);
});

test('T-E-03: пан, зум и выделение работают при видимом контроле; узкий вьюпорт — контрол доступен', async ({
  page,
}) => {
  await expect(page.getByTestId('canvas-add')).toBeVisible();
  // Панорамирование перетаскиванием подложки — трансформация канвы меняется.
  const before = await canvasTransform(page);
  await page.locator('.react-flow__pane').hover({ position: { x: 520, y: 320 } });
  await page.mouse.down();
  await page.mouse.move(380, 200, { steps: 5 });
  await page.mouse.up();
  const after = await canvasTransform(page);
  expect(after).not.toBe(before);
  // Зум кнопкой панели масштаба.
  await page.getByTestId('zoom-in').click();
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  // Выделение узла кликом.
  await page.locator('.react-flow__node').first().click();
  await expect(page.locator('.react-flow__node.selected').first()).toBeVisible();
  // Узкий вьюпорт (минимум задания 3.1 — 760px): панель команд переносится,
  // Add-контрол остаётся видимым и открывает меню (AC-3).
  await page.setViewportSize({ width: 760, height: 700 });
  await expect(page.getByTestId('canvas-add')).toBeVisible();
  await page.getByTestId('canvas-add').click();
  await expect(page.getByTestId('canvas-add-domain')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('canvas-add-domain')).toHaveCount(0);
});

test('T-E-04: создание из канвы — одна операция истории (Ctrl+Z отменяет, Ctrl+Y возвращает)', async ({
  page,
}) => {
  await page.getByTestId('canvas-add').click();
  await page.getByTestId('canvas-add-domain').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(10);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
  await page.keyboard.press('Control+y');
  await expect(page.locator('.react-flow__node')).toHaveCount(10);
});

test('T-E-05: панельный путь создания остаётся работоспособным (регрессия AC-5)', async ({
  page,
}) => {
  // Тулбар «Правка»: «+ Домен» и «+ Внешняя система» работают как раньше.
  await page.getByTestId('add-domain').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(10);
  await page.getByTestId('add-external').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(11);
  // Меню «ЛГ» тулбара на месте (создание из выделенных — проверяется в
  // groups.spec.ts; здесь — только наличие меню и его пункта).
  await page.getByTestId('lg-menu').click();
  await expect(page.getByTestId('lg-create-selected')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('T-E-06: клавиатура — открытие, навигация, Escape; клик вне закрывает; доступные имена', async ({
  page,
}) => {
  const trigger = page.getByTestId('canvas-add');
  // Доступные имена (AC-6): aria-label/title по конвенции интерфейса.
  await expect(trigger).toHaveAccessibleName('Добавить элемент модели');
  // Клавиатурное открытие: Tab-фокус (фокус по focus()) и Enter.
  await trigger.focus();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('canvas-add-domain')).toBeVisible();
  // Навигация по пунктам стрелкой — фокус внутри меню.
  await page.keyboard.press('ArrowDown');
  const focusedId = await page.evaluate(() =>
    document.activeElement?.getAttribute('data-testid'),
  );
  expect(['canvas-add-domain', 'canvas-add-external', 'canvas-add-lg']).toContain(focusedId);
  // Escape закрывает меню.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('canvas-add-domain')).toHaveCount(0);
  // Клик вне меню (по подложке канвы) закрывает без мутаций.
  await trigger.click();
  await expect(page.getByTestId('canvas-add-lg')).toBeVisible();
  await page.locator('.react-flow__pane').click({ position: { x: 620, y: 420 } });
  await expect(page.getByTestId('canvas-add-lg')).toHaveCount(0);
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
});
