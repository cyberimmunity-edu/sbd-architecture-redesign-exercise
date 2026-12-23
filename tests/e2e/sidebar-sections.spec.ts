/**
 * E2E-тесты сворачивания секций боковых панелей (v0.03.02p, спецификация
 * 015, Issue #35, AC-1…AC-7).
 *
 * Ревью PR #40: тесты выполняются на ДЕМО-ПРОЕКТЕ robot (панели наполнены
 * реальным содержимым). Прежний прогон шёл на пустом проекте —
 * data-testid="demo-project" это кнопка МЕНЮ демо, а не признак загрузки —
 * поэтому «содержимое скрыто» не проверялось вовсе (T-E-04 тестировал
 * только Summary), а «список тот же» сравнивало пустые списки (0 == 0).
 *
 * Проверки:
 *  - T-E-01: каждая из 6 секций (Pool, Goals, Inspector, Summary, Dvb,
 *    Advisor) сворачивается и разворачивается кликом по toggle;
 *    aria-expanded меняется (AC-1, ФТ-3);
 *  - T-E-02: клавиатура — фокус на toggle, Enter и Space работают (AC-1);
 *  - T-E-03: независимость — ВСЕ ЧЕТЫРЕ комбинации Pool×Goals, соседи
 *    правой панели не затронуты (AC-2);
 *  - T-E-04: свёрнутая секция — компактный заголовок с доступным toggle,
 *    содержимое скрыто и не занимает высоты — по ВСЕМ шести секциям с
 *    реальным содержимым; свёрнутый Пул отдаёт высоту панели целей (AC-3);
 *  - T-E-05: состояние восстанавливается после перезагрузки, включая обе
 *    секции левой панели (AC-4);
 *  - T-E-06: сворачивание не мутирует модель — автосохранение
 *    skib-lab-state-v1 не меняется, undo-стек пуст (AC-5, ФТ-2);
 *  - T-E-07: фильтр и ПРОКРУТКА пула живут после сворачивания и
 *    разворачивания Pool (AC-5, НФТ-1: секции не размонтируются);
 *  - T-E-08: регрессия — ресайз панелей, автоскрытие боковых панелей и
 *    переключение ДАП/ДП не ломаются при свёрнутых секциях (AC-6);
 *  - T-E-09: UX-блокеры владельца по preview — повторный toggle Goals
 *    (collapse → expand, дважды, реальная видимость) и заполнение
 *    раскрытой секцией целей доступной высоты панели.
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
  // Демо-проект НЕ загружается автоматически: открываем меню и выбираем
  // robot, чтобы все секции имели реальное содержимое (7 функций, 5 целей).
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  await page.locator('[data-testid^="pool-card-"]').first().waitFor({ timeout: 15000 });
  // Даём интерфейсу осесть: Radix после закрытия меню демо отложенно
  // возвращает фокус на триггер тулбара — иначе клавиатурные проверки
  // поймают чужой фокус, а панели — пересборку раскладки.
  await page.waitForTimeout(300);
});

/** Селектор содержимого секции (скрывается при сворачивании, AC-3). */
function sectionContent(page: import('@playwright/test').Page, id: (typeof SECTIONS)[number]['id']) {
  switch (id) {
    case 'pool':
      return page.locator('[data-testid="pool-content"]');
    case 'goals':
      return page.locator('[data-testid="goals-content"]');
    case 'inspector':
      return page.locator('[data-testid="inspector-section"] [data-radix-scroll-area-viewport]');
    case 'summary':
      return page.getByTestId('summary-system-cost');
    case 'dvb':
      return page.locator('[data-testid="dvb-table"], [data-testid="dvb-empty"]');
    case 'advisor':
      return page.locator('[data-testid="advisor-list"], [data-testid="advisor-empty"]');
  }
}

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
    // Компактный заголовок с toggle остаётся доступным для разворота.
    await expect(toggle).toBeVisible();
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

test('T-E-03: независимость — все четыре комбинации Pool×Goals', async ({ page }) => {
  const pool = page.getByTestId('pool-section');
  const goals = page.getByTestId('goals-section');

  // (P+, G+): стартовое состояние — обе раскрыты.
  await expect(pool).toHaveAttribute('data-state', 'expanded');
  await expect(goals).toHaveAttribute('data-state', 'expanded');

  // (P−, G+): сворачиваем Pool — Goals не тронут.
  await page.getByTestId('pool-section-toggle').click();
  await expect(pool).toHaveAttribute('data-state', 'collapsed');
  await expect(goals).toHaveAttribute('data-state', 'expanded');

  // (P−, G−): сворачиваем Goals поверх свёрнутого Pool — обе секции
  // остаются свёрнутыми (устойчиво, состояние не «отскакивает»).
  await page.getByTestId('goals-section-toggle').click();
  await expect(pool).toHaveAttribute('data-state', 'collapsed');
  await expect(goals).toHaveAttribute('data-state', 'collapsed');
  await page.waitForTimeout(400);
  await expect(pool).toHaveAttribute('data-state', 'collapsed');
  await expect(goals).toHaveAttribute('data-state', 'collapsed');

  // (P+, G−): разворачиваем Pool — Goals остаётся свёрнутым.
  await page.getByTestId('pool-section-toggle').click();
  await expect(pool).toHaveAttribute('data-state', 'expanded');
  await expect(goals).toHaveAttribute('data-state', 'collapsed');

  // Возврат в (P+, G+).
  await page.getByTestId('goals-section-toggle').click();
  await expect(goals).toHaveAttribute('data-state', 'expanded');

  // Правая панель не зависит от левой: сворачивание Inspector не трогает
  // нижнюю группу (Summary, Dvb, Advisor).
  await page.getByTestId('inspector-section-toggle').click();
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');
  for (const id of ['summary-section', 'dvb-section', 'advisor-section']) {
    await expect(page.getByTestId(id)).toHaveAttribute('data-state', 'expanded');
  }
  // Разворачиваем Inspector — Goals (левая панель) остаётся раскрытой.
  await page.getByTestId('inspector-section-toggle').click();
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'expanded');
  await expect(goals).toHaveAttribute('data-state', 'expanded');
});

test('T-E-04: свёрнутая секция — компактный заголовок, содержимое скрыто (все шесть секций)', async ({ page }) => {
  for (const section of SECTIONS) {
    const content = sectionContent(page, section.id);
    const toggle = page.getByTestId(`${section.testId}-toggle`);
    const sectionEl = page.getByTestId(section.testId);

    // Содержимое реально есть и видимо в развёрнутом виде (демо-проект).
    await expect(content.first()).toBeVisible();
    const expandedHeight = (await sectionEl.boundingBox())!.height;

    // Для Пула запоминаем высоту панели целей: сворачивание должно отдать
    // ей место, а не оставить пустоту (решение владельца по Issue #35).
    const goalsPanelHeightBefore = section.id === 'pool'
      ? (await page.getByTestId('goals-panel').boundingBox())!.height
      : 0;

    await toggle.click();
    // Заголовок с toggle остаётся видимым и доступным.
    await expect(toggle).toBeVisible();
    await expect(sectionEl).toHaveAttribute('data-state', 'collapsed');
    // Содержимое скрыто и не занимает высоту (AC-3) — в том числе списки
    // Пула и Целей, прежде остававшиеся видимыми (ревью PR #40).
    await expect(content.first()).toBeHidden();
    const collapsedHeight = (await sectionEl.boundingBox())!.height;
    expect(collapsedHeight).toBeLessThan(expandedHeight);

    if (section.id === 'pool') {
      // Место отдано соседней секции: панель целей выросла.
      await expect
        .poll(async () => (await page.getByTestId('goals-panel').boundingBox())!.height)
        .toBeGreaterThan(goalsPanelHeightBefore + 100);
    }

    // Разворот возвращает содержимое.
    await toggle.click();
    await expect(content.first()).toBeVisible();
  }
});

test('T-E-05: состояние секций сохраняется между перезагрузками (включая левую панель)', async ({ page }) => {
  await page.getByTestId('pool-section-toggle').click();
  await page.getByTestId('goals-section-toggle').click();
  await page.getByTestId('dvb-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('dvb-section')).toHaveAttribute('data-state', 'collapsed');
  await page.reload();
  // После перезагрузки демо восстанавливается автосохранением, но свёрнутый
  // Пул скрывает карточки — ждём появления в DOM, а не видимости.
  await page.locator('[data-testid^="pool-card-"]').first().waitFor({ state: 'attached', timeout: 15000 });
  // Все три секции остались свёрнутыми; содержимое пула скрыто.
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.getByTestId('dvb-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.locator('[data-testid^="pool-card-"]').first()).toBeHidden();
  // Остальные секции остались раскрытыми.
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'expanded');
  await expect(page.getByTestId('advisor-section')).toHaveAttribute('data-state', 'expanded');
});

test('T-E-06: сворачивание всех секций не мутирует модель и историю', async ({ page }) => {
  const stateBefore = await page.evaluate(
    () => window.localStorage.getItem('skib-lab-state-v1'),
  );
  // Загрузка демо — сама по себе операция истории: undo доступен ДО
  // сворачиваний; сворачивания не должны ничего добавить (состояние undo
  // не меняется, стек не растёт).
  const undoEnabledBefore = await page.getByTestId('undo').isEnabled();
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
  // История не выросла: undo остался ровно в том же состоянии, что и до
  // сворачиваний (демо могло оставить записи — свернуть их нельзя).
  if (undoEnabledBefore) {
    await expect(page.getByTestId('undo')).toBeEnabled();
  } else {
    await expect(page.getByTestId('undo')).toBeDisabled();
  }
});

test('T-E-07: фильтр и прокрутка пула сохраняются после сворачивания/разворачивания (forceMount)', async ({ page }) => {
  // Демо-проект: карточки есть.
  const cardsAll = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsAll).toBeGreaterThan(0);

  // Фильтр реально влияет на список: в robot нет размещений — фильтр
  // «размещённые» даёт пустой список (0 карточек против cardsAll).
  await page.getByRole('tab', { name: 'размещённые' }).click();
  await expect(page.getByRole('tab', { name: 'размещённые' })).toHaveAttribute('aria-selected', 'true');
  const cardsPlaced = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsPlaced).toBe(0);

  // Включаем фильтр «свободные» — все карточки robot на месте.
  await page.getByRole('tab', { name: 'свободные' }).click();
  await expect(page.getByRole('tab', { name: 'свободные' })).toHaveAttribute('aria-selected', 'true');
  const cardsFree = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsFree).toBe(cardsAll);

  // Прокручиваем список пула (демо-проект: список выше области прокрутки).
  const viewport = page.locator('[data-testid="pool-content"] [data-radix-scroll-area-viewport]');
  const scrollable = await viewport.evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(scrollable).toBeGreaterThan(40);
  const scrollTopBefore = await viewport.evaluate((el) => {
    el.scrollTop = Math.floor((el.scrollHeight - el.clientHeight) / 2);
    return el.scrollTop;
  });
  expect(scrollTopBefore).toBeGreaterThan(0);

  // Сворачиваем и разворачиваем Pool: содержимое скрывается, но не
  // размонтируется — фильтр и прокрутка обязаны сохраниться (НФТ-1).
  await page.getByTestId('pool-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  await expect(page.locator('[data-testid^="pool-card-"]').first()).toBeHidden();
  await page.getByTestId('pool-section-toggle').click();
  await expect(page.locator('[data-testid^="pool-card-"]').first()).toBeVisible();

  // Фильтр сохранился: вкладка выбрана, список тот же.
  await expect(page.getByRole('tab', { name: 'свободные' })).toHaveAttribute('aria-selected', 'true');
  const cardsAfter = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsAfter).toBe(cardsFree);
  // Прокрутка сохранилась.
  const scrollTopAfter = await viewport.evaluate((el) => el.scrollTop);
  expect(scrollTopAfter).toBe(scrollTopBefore);
});

test('T-E-09: UX-блокеры владельца — повторный toggle Goals и заполнение доступной высоты', async ({ page }) => {
  // Прогон preview PR #40 владельцем: (1) collapse → expand секции целей
  // «не разворачивается нормально»; (2) раскрытая Goals не занимала
  // доступную высоту. Проверяем реальную видимость содержимого и геометрию,
  // не только aria-expanded.

  // (1) Повторный цикл collapse → expand, дважды: содержимое реально
  // скрывается и реально возвращается.
  const firstGoal = page.locator('[data-testid^="goal-card-"]').first();
  for (let i = 0; i < 2; i++) {
    await page.getByTestId('goals-section-toggle').click();
    await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
    await expect(page.getByTestId('goals-content')).toBeHidden();
    await expect(firstGoal).toBeHidden();
    await page.getByTestId('goals-section-toggle').click();
    await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'expanded');
    await expect(page.getByTestId('goals-content')).toBeVisible();
    await expect(firstGoal).toBeVisible();
  }

  // (2) Раскрытая Goals занимает доступную высоту боковой панели: при
  // свёрнутом Пуле панель целей вырастает, и содержимое (список) заполняет
  // панель, а не пустоту под заголовком.
  const goalsPanel = page.getByTestId('goals-panel');
  const goalsContent = page.getByTestId('goals-content');
  const panelH0 = (await goalsPanel.boundingBox())!.height;
  const contentH0 = (await goalsContent.boundingBox())!.height;
  expect(contentH0).toBeGreaterThan(80); // список целей видимо занимает место

  await page.getByTestId('pool-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
  // Панель целей получила место свёрнутого Пула.
  await expect
    .poll(async () => (await goalsPanel.boundingBox())!.height)
    .toBeGreaterThan(panelH0 + 100);
  // Содержимое выросло вместе с панелью и занимает её существенную часть.
  const panelH1 = (await goalsPanel.boundingBox())!.height;
  const contentH1 = (await goalsContent.boundingBox())!.height;
  expect(contentH1).toBeGreaterThan(contentH0 + 100);
  expect(contentH1).toBeGreaterThan(panelH1 * 0.8);

  // Возврат: разворачиваем Пул — пропорции восстанавливаются, Goals жива.
  await page.getByTestId('pool-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  await expect(firstGoal).toBeVisible();
  await expect
    .poll(async () => (await goalsPanel.boundingBox())!.height)
    .toBeLessThan(panelH1 - 100);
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
  // Секции остаются свёрнутыми: ресайз соседней панели не «отскакивает»
  // состояние (первый колбэк укладки отрабатывает до hydrate).
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');

  // Переключение в режим ДП и обратно — панель ДАП в порядке.
  await page.getByTestId('mode-sequence').click();
  // Панель ДАП-режима скрыта, левые панели ДП видимы — режим переключился.
  await expect(page.getByTestId('pool-section')).toBeHidden();
  await expect(page.getByTestId('inspector-section')).toBeHidden();
  await page.getByTestId('mode-architecture').click();
  await expect(page.getByTestId('pool-section')).toBeVisible();
  // Состояние секции пережило переключение режимов.
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');

  // Автоскрытие боковых панелей: включаем и панель превращается в рейку,
  // секции внутри не ломают этот механизм.
  await page.evaluate(() => {
    const raw = window.localStorage.getItem('skib-appearance-v1');
    const parsed = raw ? JSON.parse(raw) : {};
    parsed.autoHidePanels = true;
    window.localStorage.setItem('skib-appearance-v1', JSON.stringify(parsed));
  });
  await page.reload();
  // Автоскрытие работает: панель свёрнута в рейку до наведения — секции
  // внутри неё не ломают механизм (AC-6). Наведение разворачивает панель,
  // и свёрнутый Pool виден как компактный заголовок.
  const rail = page.getByRole('button', { name: /Панели слева/ });
  await expect(rail).toBeVisible();
  await rail.hover();
  await expect(page.getByTestId('pool-section')).toBeVisible();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'collapsed');
});
