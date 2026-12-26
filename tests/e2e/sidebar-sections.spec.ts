/**
 * E2E-тесты сворачивания секций боковых панелей (v0.03.02p, спецификация
 * 015, Issue #35, AC-1…AC-7).
 *
 * Ревью PR #40: тесты выполняются на ДЕМО-ПРОЕКТЕ — ПРИМЕР 5
 * (demo-refinery-optimized, пятый пункт меню «Примеры»; директива
 * владельца) — панели наполнены реальным содержимым (10 функций,
 * все размещены; 7 целей; 3 предположения). Прежний прогон шёл на пустом
 * проекте — data-testid="demo-project" это кнопка МЕНЮ демо, а не признак
 * загрузки — поэтому «содержимое скрыто» не проверялось вовсе (T-E-04
 * тестировал только Summary), а «список тот же» сравнивал пустые списки
 * (0 == 0).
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
 *  - T-E-06: сворачивание/раскрытие Pool и Goals не влияет на модель:
 *    автосохранение байт-идентично, undo/redo в тех же состояниях, первый
 *    Ctrl+Z отменяет ИМЕННО загрузку примера (не сворачивание), Ctrl+Y
 *    возвращает модель байт-в-байт — история не росла (AC-5, ФТ-2);
 *  - T-E-07: фильтр и ПРОКРУТКА пула живут после сворачивания и
 *    разворачивания Pool (AC-5, НФТ-1: секции не размонтируются);
 *  - T-E-08: регрессия — ресайз РЕАЛЬНО меняет геометрию панелей (drag с
 *    замером DOM-размеров до/после), секции остаются независимыми после
 *    resize, автоскрытие боковых панелей и переключение ДАП/ДП живы (AC-6);
 *  - T-E-09: UX-блокеры владельца по preview — повторный toggle Goals
 *    (collapse → expand, дважды, реальная видимость) и заполнение
 *    раскрытой секцией целей доступной высоты панели.
 *  - T-E-10: регрессия #56 — развёрнутая секция Пула/Целей занимает
 *    доступную высоту группы (без застревания на minSize после
 *    drag-сворачивания), поглотитель пуст под развёрнутой секцией,
 *    состояние согласовано после перезагрузки, устаревший сохранённый
 *    layout прошлой версии (goals-v2) не применяется.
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
  // Директива владельца: UI/UX-проверки — на ПРИМЕРЕ 5 (demo-refinery-
  // optimized, пятый пункт меню «Примеры»). data-testid="demo-project" —
  // это КНОПКА меню, а не признак загруженного проекта.
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-refinery-optimized').click();
  // Проект действительно загружен: реальное содержимое ОБЕИХ панелей —
  // карточки пула, карточки целей, предположения — ненулевое и видимое.
  const cards = page.locator('[data-testid^="pool-card-"]');
  await cards.first().waitFor({ timeout: 15000 });
  await expect(cards.first()).toBeVisible();
  await expect(page.locator('[data-testid^="goal-card-"]').first()).toBeVisible();
  await expect(page.getByTestId('assumptions-panel')).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(0);
  expect(await page.locator('[data-testid^="goal-card-"]').count()).toBeGreaterThan(0);
  // Radix после закрытия меню демо отложенно возвращает фокус на триггер
  // тулбара — ждём именно фокус, иначе клавиатурные проверки поймают
  // чужой фокус, а панели — пересборку раскладки.
  await expect(page.getByTestId('demo-project')).toBeFocused();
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
  // Анимация сворачивания завершилась (содержимое реально скрыто) —
  // устойчивость проверяется после неё, а не по таймеру.
  await expect(page.getByTestId('goals-content')).toBeHidden();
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

test('T-E-06: collapse/expand Pool/Goals не влияет на модель, историю и сохранение', async ({ page }) => {
  // Снимки состояния ДО вмешательства.
  const readAutosave = () =>
    page.evaluate(() => window.localStorage.getItem('skib-lab-state-v1'));
  const readUndoRedo = async () => ({
    undo: await page.getByTestId('undo').isEnabled(),
    redo: await page.getByTestId('redo').isEnabled(),
  });
  const stateBefore = await readAutosave();
  const undoRedoBefore = await readUndoRedo();
  // Пример 5 загружен одной операцией истории (loadState → commitHistory):
  // undo доступен, redo нет — это базовая точка отсчёта.
  expect(undoRedoBefore).toEqual({ undo: true, redo: false });
  const cardsBefore = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsBefore).toBeGreaterThan(0);

  // Вмешательство: несколько циклов collapse/expand Pool и Goals
  // (секция за секцией, независимо) + остальные секции.
  const toggleAll = async (collapse: boolean) => {
    for (const section of SECTIONS) {
      const el = page.getByTestId(section.testId);
      if ((await el.getAttribute('data-state')) === (collapse ? 'expanded' : 'collapsed')) {
        await page.getByTestId(`${section.testId}-toggle`).click();
      }
    }
  };
  await toggleAll(true); // свернуть всё
  await toggleAll(false); // развернуть всё
  await toggleAll(true); // свернуть всё снова
  for (const section of SECTIONS) {
    await expect(page.getByTestId(section.testId)).toHaveAttribute('data-state', 'collapsed');
  }

  // 1) Содержимое модели не изменилось: автосохранение байт-идентично.
  expect(await readAutosave()).toBe(stateBefore);
  // 2) Новых записей истории нет: undo/redo ровно в тех же состояниях.
  expect(await readUndoRedo()).toEqual(undoRedoBefore);

  // 3) Поведенческое доказательство отсутствия записей: первый Ctrl+Z
  // ОБЯЗАН отменить загрузку примера (последнюю реальную операцию), а не
  // «съесть» сворачивание. Если бы collapse/expand писали историю, демо
  // осталось бы на канве после этого undo.
  await page.keyboard.press('Control+z');
  // Автосохранение догнало отмену загрузки примера (дебаунс) — после
  // него карточки и кнопки истории уже пересобраны.
  await expect.poll(readAutosave).not.toBe(stateBefore);
  expect(await page.locator('[data-testid^="pool-card-"]').count()).toBe(0);
  expect(await readUndoRedo()).toEqual({ undo: false, redo: true });
  const stateAfterUndo = await readAutosave();
  expect(stateAfterUndo).not.toBe(stateBefore); // модель действительно вернулась

  // 4) Ctrl+Y возвращает пример: карточек столько же, автосохранение
  // байт-в-байт совпадает с исходным (сохранение проекта не искажено).
  await page.keyboard.press('Control+y');
  await expect
    .poll(async () => page.locator('[data-testid^="pool-card-"]').count())
    .toBe(cardsBefore);
  await expect.poll(readAutosave).toBe(stateBefore);
  expect(await readUndoRedo()).toEqual(undoRedoBefore);
});

test('T-E-07: фильтр и прокрутка пула сохраняются после сворачивания/разворачивания (forceMount)', async ({ page }) => {
  // Пример 5: карточки есть, ВСЕ функции размещены (итог оптимизации).
  const cardsAll = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsAll).toBeGreaterThan(0);

  // Фильтр реально влияет на список: «свободные» на примере 5 пуст
  // (0 карточек против cardsAll — все размещения из фикстуры).
  await page.getByRole('tab', { name: 'свободные' }).click();
  await expect(page.getByRole('tab', { name: 'свободные' })).toHaveAttribute('aria-selected', 'true');
  expect(await page.locator('[data-testid^="pool-card-"]').count()).toBe(0);

  // Фильтр «размещённые» возвращает полный список — его и проверяем на
  // сохранение (на примере 5 это все карточки).
  await page.getByRole('tab', { name: 'размещённые' }).click();
  await expect(page.getByRole('tab', { name: 'размещённые' })).toHaveAttribute('aria-selected', 'true');
  const cardsPlaced = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsPlaced).toBe(cardsAll);

  // Прокручиваем список пула (пример 5: 10 карточек — список выше
  // области прокрутки).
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
  await expect(page.getByRole('tab', { name: 'размещённые' })).toHaveAttribute('aria-selected', 'true');
  const cardsAfter = await page.locator('[data-testid^="pool-card-"]').count();
  expect(cardsAfter).toBe(cardsPlaced);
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

test('T-E-08: ресайз реально меняет геометрию; секции независимы после resize; режимы живы', async ({ page }) => {
  // Замер исходной геометрии левой панели (обе секции раскрыты).
  const poolSection = page.getByTestId('pool-section');
  const goalsPanel = page.getByTestId('goals-panel');
  const poolH0 = (await poolSection.boundingBox())!.height;
  const goalsH0 = (await goalsPanel.boundingBox())!.height;

  // Разделитель «высота области целей» — по доступному имени (AC-6).
  const goalsHandle = page.locator(
    '[data-panel-resize-handle-id][aria-label*="Цели безопасности"]',
  );
  await expect(goalsHandle).toBeVisible();
  const box = await goalsHandle.boundingBox();
  expect(box).toBeTruthy();
  // Drag ВВЕРХ на 80px: пул сжимается, цели растут.
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2 - 80, { steps: 6 });
  await page.mouse.up();

  // Фактическое изменение размера (DOM-геометрия, не только наличие handle):
  // пул потерял высоту, цели её получили (сумма ~константа) — опрос до
  // фактического применения, затем фиксация устоявшихся значений.
  await expect
    .poll(async () => (await poolSection.boundingBox())!.height)
    .toBeLessThanOrEqual(poolH0 - 40);
  await expect
    .poll(async () => (await goalsPanel.boundingBox())!.height)
    .toBeGreaterThanOrEqual(goalsH0 + 40);
  const poolH1 = (await poolSection.boundingBox())!.height;
  const goalsH1 = (await goalsPanel.boundingBox())!.height;

  // Независимость Pool/Goals сохраняется после resize: сворачивание пула
  // по-прежнему отдаёт место целям, разворачивание возвращает.
  await page.getByTestId('pool-section-toggle').click();
  await expect(poolSection).toHaveAttribute('data-state', 'collapsed');
  await expect
    .poll(async () => (await goalsPanel.boundingBox())!.height)
    .toBeGreaterThan(goalsH1 + 100);
  await page.getByTestId('pool-section-toggle').click();
  await expect(poolSection).toHaveAttribute('data-state', 'expanded');
  await expect
    .poll(async () => (await goalsPanel.boundingBox())!.height)
    .toBeLessThan(goalsH1 + 100);
  // Пул сохранил уменьшенный размер (resize не откатился разворотом секции).
  expect(poolH1).toBeLessThan(poolH0);

  // Сворачивание/раскрытие целей после resize работает: содержимое
  // реально скрывается и возвращается.
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.getByTestId('goals-content')).toBeHidden();
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.locator('[data-testid^="goal-card-"]').first()).toBeVisible();

  // Правая панель: вертикальный ресайз «Расчёт и статус» тоже реально
  // работает — граница (разделитель) смещается на фактическое расстояние;
  // секции остаются в своих состояниях.
  await page.getByTestId('inspector-section-toggle').click();
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');
  const summaryHandle = page.locator(
    '[data-panel-resize-handle-id][aria-label*="Расчёт и статус системы"]',
  );
  await expect(summaryHandle).toBeVisible();
  const sbox = await summaryHandle.boundingBox();
  const handleY0 = sbox!.y + sbox!.height / 2;
  await page.mouse.move(sbox!.x + sbox!.width / 2, sbox!.y + sbox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(sbox!.x + sbox!.width / 2, sbox!.y + sbox!.height / 2 - 50, { steps: 5 });
  await page.mouse.up();
  // Граница реально сместилась вверх на ~50px (layout применил drag) —
  // опрос до фактического смещения.
  await expect
    .poll(async () => {
      const s = await summaryHandle.boundingBox();
      return s ? s.y + s.height / 2 : handleY0;
    })
    .toBeLessThanOrEqual(handleY0 - 30);
  // Свёрнутый Inspector остался свёрнутым: ресайз не «отскакивает»
  // состояние секции.
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');

  // Переключение в режим ДП и обратно — панель ДАП в порядке.
  await page.getByTestId('mode-sequence').click();
  // Панель ДАП-режима скрыта в ДП — режим переключился.
  await expect(page.getByTestId('pool-section')).toBeHidden();
  await expect(page.getByTestId('inspector-section')).toBeHidden();
  await page.getByTestId('mode-architecture').click();
  await expect(page.getByTestId('pool-section')).toBeVisible();
  // Состояния секций пережили переключение режимов.
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  await expect(page.getByTestId('inspector-section')).toHaveAttribute('data-state', 'collapsed');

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
  // и секции видны в прежних состояниях.
  const rail = page.getByRole('button', { name: /Панели слева/ });
  await expect(rail).toBeVisible();
  await rail.hover();
  await expect(page.getByTestId('pool-section')).toBeVisible();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  await expect(page.locator('[data-testid^="pool-card-"]').first()).toBeVisible();
});

test('T-E-10: регрессия #56 — развёрнутая секция занимает доступную высоту, поглотитель пуст', async ({
  page,
}) => {
  // Жалоба владельца (Issue #56): панель целей получала ~10–20% высоты при
  // развёрнутой секции, список скроллился внутри, а ниже зияла пустота
  // поглотителя (до 80%). Причины: expand() без записи «размера до
  // сворачивания» (застревание на minSize после drag-сворачивания),
  // maxSize={80} поглотителя (не давал средней панели дойти до collapsedSize)
  // и восстановление устаревшего сохранённого layout как есть.
  const goalsPanel = page.getByTestId('goals-panel');
  const group = page.getByTestId('left-sections-group');
  const absorber = page.getByTestId('left-absorber');
  const firstGoal = page.locator('[data-testid^="goal-card-"]').first();

  const goalsShare = async () => {
    const [g, t] = await Promise.all([goalsPanel.boundingBox(), group.boundingBox()]);
    return g!.height / t!.height;
  };
  const absorberHeight = async () => (await absorber.boundingBox())!.height;

  // (1) Pool− → Goals− → Goals+ (toggle): панель целей получает ВСЁ место
  // свёрнутого Пула, пустота под развёрнутой секцией исчезает.
  await page.getByTestId('pool-section-toggle').click();
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  // Обе свёрнуты — поглотитель принял остаток (легитимное состояние).
  await expect.poll(absorberHeight).toBeGreaterThan(200);
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'expanded');
  await expect(firstGoal).toBeVisible();
  // Секция целей заняла всё место кроме заголовка Пула (≈90% группы).
  await expect.poll(goalsShare).toBeGreaterThan(0.8);
  // Пустоты под развёрнутой секцией нет.
  await expect.poll(absorberHeight).toBeLessThan(4);

  // (2) Возврат Пула — дефолтный сплит 52/48 (AC Issue #56).
  await page.getByTestId('pool-section-toggle').click();
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');
  await expect.poll(goalsShare).toBeLessThan(0.6);
  await expect.poll(absorberHeight).toBeLessThan(4);

  // (3) P1 (Issue #56): drag-сворачивание Целей до упора → разворот
  // toggle-ом возвращает дефолтный сплит (было: застревание на minSize 8%).
  // Конец drag клампится внутрь группы: mouse.up за пределами окна не
  // доставляет pointerup в документ (артефакт CDP), dragState библиотеки
  // зависает и блокирует pointer-events панелей — не сценарий реального
  // браузера (там pointerup доходит через pointer capture).
  const goalsHandle = page.locator(
    '[data-panel-resize-handle-id][aria-label*="Цели безопасности"]',
  );
  const groupBox = await group.boundingBox();
  const handleBox = await goalsHandle.boundingBox();
  const dragEndY = Math.min(handleBox!.y + 320, groupBox!.y + groupBox!.height - 20);
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + 5, dragEndY, { steps: 8 }); // вниз — Цели к полу
  await page.mouse.up();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'collapsed');
  await page.getByTestId('goals-section-toggle').click();
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'expanded');
  await expect(firstGoal).toBeVisible();
  await expect.poll(goalsShare).toBeGreaterThan(0.4);
  await expect.poll(absorberHeight).toBeLessThan(4);
  await expect(page.getByTestId('pool-section')).toHaveAttribute('data-state', 'expanded');

  // (4) Persist: согласованное состояние переживает перезагрузку.
  await page.reload();
  await expect(firstGoal).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'expanded');
  await expect.poll(goalsShare).toBeGreaterThan(0.4);
  await expect.poll(absorberHeight).toBeLessThan(4);

  // (5) Устаревший сохранённый layout прошлой версии [52, 20, 28] — тот самый
  // «Goals ~20%» из жалобы владельца — не применяется: ключ autosave поднят
  // до skib-lab-goals-v3, старые записи игнорируются, дефолт 52/48.
  await page.evaluate(() => {
    window.localStorage.setItem(
      'react-resizable-panels:skib-lab-goals-v2',
      JSON.stringify({
        '{"collapsedSize":10,"collapsible":true,"defaultSize":52,"minSize":10},{"collapsedSize":8,"collapsible":true,"defaultSize":48,"minSize":8},{"maxSize":80,"minSize":0}':
          { expandToSizes: {}, layout: [52, 20, 28] },
      }),
    );
  });
  await page.reload();
  await expect(firstGoal).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('goals-section')).toHaveAttribute('data-state', 'expanded');
  await expect.poll(goalsShare).toBeGreaterThan(0.4);
  await expect.poll(absorberHeight).toBeLessThan(4);
});
