/**
 * E2E-тесты сворачивания секций боковых панелей (v0.03.02l, спецификация 015,
 * Issue #35, AC-1…AC-7).
 *
 * Проверки:
 *  - T-E-01: каждая из 6 секций (Pool, Goals, Inspector, Summary, Dvb,
 *    Advisor) сворачивается и разворачивается кликом по toggle; aria-expanded
 *    меняется (AC-1, ФТ-3);
 *  - T-E-02: клавиатура — фокус на toggle, Enter и Space работают (AC-1);
 *  - T-E-03: состояния секций независимы — сворачивание Goals не трогает
 *    Pool, сворачивание Inspector не трогает Summary/Dvb/Advisor (AC-2);
 *  - T-E-04: свёрнутая секция оставляет компактный заголовок с доступным
 *    toggle; содержимое скрыто и не занимает высоту (AC-3);
 *  - T-E-05: состояние восстанавливается после перезагрузки (AC-4);
 *  - T-E-06: сворачивание не мутирует модель — автосохранение
 *    skib-lab-state-v1 не меняется, undo-стек пуст (AC-5, ФТ-2);
 *  - T-E-07: фильтр пула «свободные» живёт после сворачивания/разворачивания
 *    Pool (AC-5, НФТ-1: секции не размонтируются);
 *  - T-E-08: регрессия — ресайз панелей, автоскрытие боковых панелей и
 *    переключение ДАП/ДП не ломаются при свёрнутых секциях (AC-6).
 */

import { expect, test } from '@playwright/test';

const SECTIONS = [
  { id: 'pool', testId: 'pool-section', title: 'Пул функций безопасности' },
  { id: 'goals', testId: 'goals-section', title: 'Цели безопасности' },
  { id: 'inspector', testId: 'inspector-section', title: 'Инспектор' },
  { id: 'summary', testId: 'summary-section', title: 'Расчёт и статус системы' },
  { id: 'dvb', testId: 'dvb-section', title: 'Расширенный анализ ДВБ' },
  { id: 'advisor', testId: 'advisor-section', title: 'Советы по архитектуре' },
] as const;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  // Демо-проект robot загружен по умолчанию — панели наполнены.
  await expect(page.getByTestId('demo-project')).toBeVisible();
});

test('T-E-01: каждая секция сворачивается и разворачивается кликом; aria-expanded меняется', async ({ page }) => {
  for (const section of SECTIONS) {
    const toggle = page.getByTestId(`${section.testId}-toggle`);
    await expect(toggle).toBeVisible();
    // Секция раскрыта: контент виден, aria-expanded=true.
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId(section.testId)).toHaveAttribute('data-state', 'expanded');
    // Сворачивание кликом.
    await toggle.click();
    await expect(page.getByTestId(section.testId)).toHaveAttribute('data-state', 'collapsed');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Разворачивание обратно кликом по компактному заголовку.
    await page.getByTestId(`${section.testId}-toggle`).click();
    await expect(page.getByTestId(section.testId)).toHaveAttribute('data-state', 'expanded');
  }
});

test('T-E-02: клавиатура — Enter и Space переключают секцию', async ({ page }) => {
  const toggle = page.getByTestId('pool-section-toggle');
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  await page.keyboard.press('Space');
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
});

test('T-E-03: состояния секций независимы', async ({ page }) => {
  // Сворачиваем Goals — Pool не тронут.
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  // Сворачиваем Inspector — нижняя группа правой панели не тронута.
  await page.getByTestId('inspector-section-toggle').click();
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');
  for (const id of ['summary-section', 'dvb-section', 'advisor-section']) {
    await expect(page.getByTestId(id)).toHaveAttribute('data-state', 'expanded');
  }
  // Разворачиваем Goals — Inspector остаётся свёрнутым.
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'expanded');
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');
});

test('T-E-04: свёрнутая секция — компактный заголовок, содержимое скрыто', async ({ page }) => {
  const section = page.getByTestId('summary-section');
  const toggle = page.getByTestId('summary-section-toggle');
  const cost = page.getByTestId('summary-system-cost');
  await expect(cost).toBeVisible();
  const expandedHeight = (await section.boundingBox())!.height;
  await toggle.click();
  // Заголовок с toggle остаётся видимым и доступным.
  await expect(toggle).toBeVisible();
  await expect(page.getByTestId('summary-section')).toHaveAttribute('data-state', 'collapsed');
  // Содержимое скрыто: главная метрика не видима и не занимает высоту.
  await expect(cost).toBeHidden();
  const collapsedHeight = (await section.boundingBox())!.height;
  expect(collapsedHeight).toBeLessThan(expandedHeight);
});

test('T-E-05: состояние секций сохраняется между перезагрузками', async ({ page }) => {
  await page.getByTestId('goals-section-toggle').click();
  await page.getByTestId('dvb-section-toggle').click();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('dvb-section')).toHaveAttribute('data-state', 'collapsed');
  await page.reload();
  await expect(page.getByTestId('demo-project')).toBeVisible();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('dvb-section')).toHaveAttribute('data-state', 'collapsed');
  // Остальные секции остались раскрытыми.
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  await expect(page.getByTestId('advisor-section')).toHaveAttribute('data-state', 'expanded');
});

test('T-E-06: сворачивание всех секций не мутирует модель и историю', async ({ page }) => {
  const stateBefore = await page.evaluate(
    () => window.localStorage.getItem('skib-lab-state-v1'),
  );
  for (const section of SECTIONS) {
    const toggle = page.getByTestId(`${section.testId}-toggle`);
    if ((await page.getByTestId(section.testId).getAttribute('data-state')) === 'expanded') {
      await toggle.click();
    }
  }
  for (const section of SECTIONS) {
    await expect(page.getByTestId(section.testId)).toHaveAttribute('data-state', 'collapsed');
  }
  // Автосохранение модели не изменилось: сворачивание — не операция истории.
  const stateAfter = await page.evaluate(
    () => window.localStorage.getItem('skib-lab-state-v1'),
  );
  expect(stateAfter).toBe(stateBefore);
  // Undo недоступен: история операций пуста.
  await expect(page.getByTestId('undo')).toBeDisabled();
});

test('T-E-07: фильтр пула сохраняется после сворачивания/разворачивания (forceMount)', async ({ page }) => {
  // Включаем фильтр «свободные».
  await page.getByRole('tab', { name: 'свободные' }).click();
  const counter = page.getByTestId('pool-content');
  await expect(counter).toBeVisible();
  const cardsFree = await page.locator('[data-testid^="pool-card-"], [data-testid="pool-content"] .rounded-md.border').count();
  // Сворачиваем и разворачиваем Pool.
  await page.getByTestId('pool-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  await page.getByTestId('pool-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  // Фильтр сохранился: вкладка всё ещё выбрана, список тот же.
  await expect(page.getByRole('tab', { name: 'свободные' })).toHaveAttribute('aria-selected', 'true');
  const cardsAfter = await page.locator('[data-testid^="pool-card-"], [data-testid="pool-content"] .rounded-md.border').count();
  expect(cardsAfter).toBe(cardsFree);
});

test('T-E-08: регрессия — ресайз, автоскрытие панелей и режим ДАП/ДП живы', async ({ page }) => {
  // Сворачиваем секции в обеих панелях.
  await page.getByTestId('pool-section-toggle').click();
  await page.getByTestId('inspector-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');
  // Вертикальный ресайз правой панели: разделители доступны (AC-6).
  const handles = page.locator('[data-panel-resize-handle-id]');
  const handleCount = await handles.count();
  expect(handleCount).toBeGreaterThan(0);
  const handle = handles.nth(1);
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 40, { steps: 4 });
    await page.mouse.up();
  }
  // Переключение в режим ДП и обратно — панель ДАП в порядке.
  await page.getByTestId('mode-sequence').click();
  // Панель ДАП-режима скрыта, левые панели ДП видимы — режим переключился.
  await expect(page.getByTestId('pool-section')).toBeHidden();
  await expect(page.getByTestId('inspector-section')).toBeHidden();
  await page.getByTestId('mode-architecture').click();
  await expect(page.getByTestId('pool-section')).toBeVisible();
  // Автоскрытие боковых панелей: включаем и панель превращается в рейку,
  // секции внутри не ломают этот механизм.
  await page.evaluate(() => {
    const raw = window.localStorage.getItem('skib-appearance-v1');
    const parsed = raw ? JSON.parse(raw) : {};
    parsed.autoHidePanels = true;
    window.localStorage.setItem('skib-appearance-v1', JSON.stringify(parsed));
  });
  await page.reload();
  await expect(page.getByTestId('demo-project')).toBeVisible();
  // Автоскрытие работает: панель свёрнута в рейку до наведения — секции
  // внутри неё не ломают механизм (AC-6). Наведение разворачивает панель,
  // и свёрнутый Pool виден как компактный заголовок.
  const rail = page.getByRole('button', { name: /Панели слева/ });
  await expect(rail).toBeVisible();
  await rail.hover();
  await expect(page.getByTestId('pool-section')).toBeVisible();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
});
