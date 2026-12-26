/**
 * E2E-тесты пакетных операций с ДБ и ЛГ (v0.03.02a).
 *
 * Проверяются на примере «Робот» (4 внутренних ДБ, 2 внешние системы,
 * ЛГ-1 «Контур управления движением» из blk-plan + blk-drive):
 *  - режим рамки выделения (кнопка «Рамка»): перетаскивание по канве
 *    выделяет несколько ДБ (selectionOnDrag);
 *  - буфер обмена: вырезание выделенных ДБ (контекстное меню и Ctrl+X)
 *    и вставка в ЛГ (контекстное меню рамки, Ctrl+V) — перенос одной
 *    операцией истории;
 *  - вырезание ЛГ и вставка в другую ЛГ — вложенная ЛГ (reparentGroup);
 *  - вставка на канву: ДБ — вне ЛГ, ЛГ — на верхний уровень;
 *  - отмена (Ctrl+Z) возвращает членство и вложенность.
 *
 * Состав модели проверяется по автосохранению (localStorage,
 * ключ skib-lab-state-v1) и по экранным прямоугольникам рамок.
 */

import { expect, test, type Page } from '@playwright/test';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Архитектура из автосохранения (дебаунс 300 мс): чтение мгновенное —
 *  вызовы опрашивают ожидаемое значение (expect.poll), пока отложенная
 *  запись не догонит модель. */
async function readArch(page: Page): Promise<{
  blocks: Array<{ id: string; groupId?: string; position?: { x: number; y: number } }>;
  groups: Array<{ id: string; parentId?: string; name: string }>;
}> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem('skib-lab-state-v1');
    const arch = JSON.parse(raw as string).architecture;
    return { blocks: arch.blocks ?? [], groups: arch.groups ?? [] };
  });
}

const groupOf = async (page: Page, blockId: string): Promise<string | undefined> => {
  const arch = await readArch(page);
  return arch.blocks.find((b) => b.id === blockId)?.groupId;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  // 4 внутренних ДБ + 3 внешние системы (смежные + среда) + рамка периметра + рамка ЛГ.
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
  await expect(page.locator('[data-lg-id="lg-1"]')).toHaveCount(1);
});

test('режим рамки выделения: перетаскивание по канве выделяет несколько ДБ', async ({ page }) => {
  await page.getByTestId('toggle-box-select').click();
  await expect(page.getByTestId('toggle-box-select')).toHaveAttribute('aria-pressed', 'true');

  // Рамка вокруг двух доменов: прямоугольник, накрывающий blk-perc и blk-link.
  const boxes = await page.evaluate(() => {
    const read = (id: string): Box => {
      const el = document.querySelector(`[data-block-id="${id}"]`)!;
      const node = el.closest('.react-flow__node') as HTMLElement;
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return [read('blk-perc'), read('blk-link')];
  });
  const left = Math.min(...boxes.map((b) => b.x)) - 24;
  const top = Math.min(...boxes.map((b) => b.y)) - 24;
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + 24;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 24;
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(right, bottom, { steps: 8 });
  await page.mouse.up();

  await expect(page.locator('.react-flow__node.selected')).toHaveCount(2);
  // Выключение режима возвращает панорамирование.
  await page.getByTestId('toggle-box-select').click();
  await expect(page.getByTestId('toggle-box-select')).toHaveAttribute('aria-pressed', 'false');
});

test('правый клик при мультивыборе рамкой — меню приложения с пакетными командами, выделение сохраняется', async ({
  page,
}) => {
  await page.getByTestId('toggle-box-select').click();

  // Рамка вокруг двух доменов: прямоугольник, накрывающий blk-perc и blk-link.
  const boxes = await page.evaluate(() => {
    const read = (id: string): Box => {
      const el = document.querySelector(`[data-block-id="${id}"]`)!;
      const node = el.closest('.react-flow__node') as HTMLElement;
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return [read('blk-perc'), read('blk-link')];
  });
  const left = Math.min(...boxes.map((b) => b.x)) - 24;
  const top = Math.min(...boxes.map((b) => b.y)) - 24;
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + 24;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 24;
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(right, bottom, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(2);

  // Правый клик по одному из выделенных ДБ — контекстное меню приложения
  // (не стандартное меню браузера) с пакетными командами на весь набор.
  // React Flow накрывает выделенные ДБ оверлеем переноса выделения —
  // правый клик идёт по координатам, как у пользователя (обработчик
  // onSelectionContextMenu канвы).
  const nodeBox = await page.locator('.react-flow__node[data-id="blk-perc"]').boundingBox();
  await page.mouse.click(nodeBox!.x + nodeBox!.width / 2, nodeBox!.y + nodeBox!.height / 2, {
    button: 'right',
  });
  await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
  await expect(page.getByTestId('lg-ctx-cut-blocks')).toContainText('2');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('canvas-context-menu')).toHaveCount(0);

  // Правый клик по свободному месту ВНУТРИ рамки ЛГ: раньше меню группы
  // сбрасывало мультивыбор; теперь открывается меню домена с пакетными
  // командами, и оба выделенных ДБ остаются выделенными.
  const paneBox = await page.locator('.react-flow__pane').boundingBox();
  const lgBox = await page.locator('[data-lg-id="lg-1"]').boundingBox();
  // Точка в полосе отступа рамки ЛГ (LG_FRAME_PADDING = 24): правее и ниже
  // членов — на теле рамки (оно прозрачно для курсора) — попадает в канву.
  const inside = {
    x: lgBox!.x + lgBox!.width - 12 - paneBox!.x,
    y: lgBox!.y + lgBox!.height - 8 - paneBox!.y,
  };
  await page.locator('.react-flow__pane').click({ button: 'right', position: inside });
  await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
  await expect(page.getByTestId('lg-ctx-cut-blocks')).toContainText('2');
  // Мультивыбор цел: оба ДБ по-прежнему выделены.
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(2);
  await page.keyboard.press('Escape');

  // Без мультивыбора прежнее поведение сохраняется: правый клик по плашке —
  // меню группы (свёртывание, переименование, вставка в ЛГ…).
  await page.getByTestId('lg-chip-lg-1').click({ button: 'right' });
  await expect(page.getByTestId('lg-ctx-toggle')).toBeVisible();
});

test('вырезание нескольких ДБ и вставка в ЛГ — перенос одной операцией истории', async ({ page }) => {
  // Мультивыбор Ctrl-кликом, вырезание из контекстного меню домена.
  await page.locator('.react-flow__node[data-id="blk-perc"]').click();
  await page.locator('.react-flow__node[data-id="blk-link"]').click({ modifiers: ['Control'] });
  await page.locator('.react-flow__node[data-id="blk-perc"]').click({ button: 'right' });
  await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
  await page.getByTestId('lg-ctx-cut-blocks').click();

  // Вставка в существующую ЛГ-1 из контекстного меню рамки.
  await page.getByTestId('lg-chip-lg-1').click({ button: 'right' });
  await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
  await page.getByTestId('lg-ctx-paste-blocks').click();
  await expect(page.getByTestId('lg-chip-lg-1')).toContainText('(4)');
  await expect.poll(() => groupOf(page, 'blk-perc')).toBe('lg-1');
  await expect.poll(() => groupOf(page, 'blk-link')).toBe('lg-1');

  // Одна операция истории: Ctrl+Z возвращает прежнее членство.
  await page.keyboard.press('Control+z');
  await expect.poll(() => groupOf(page, 'blk-perc')).toBeUndefined();
  await expect.poll(() => groupOf(page, 'blk-link')).toBeUndefined();
});

test('вырезание ЛГ и вставка в другую ЛГ — вложенная ЛГ', async ({ page }) => {
  // ЛГ-2 из блока восприятия.
  await page.locator('.react-flow__node[data-id="blk-perc"]').click();
  await page.getByTestId('lg-menu').click();
  await page.getByTestId('lg-create-selected').click();
  await page.getByTestId('lg-name-input').fill('Восприятие');
  await page.getByTestId('lg-apply').click();
  await expect(page.locator('[data-lg-id="lg-2"]')).toHaveCount(1);

  // Вырезание ЛГ-2 и вставка внутрь ЛГ-1.
  await page.getByTestId('lg-chip-lg-2').click({ button: 'right' });
  await page.getByTestId('lg-ctx-cut-group').click();
  await page.getByTestId('lg-chip-lg-1').click({ button: 'right' });
  await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
  await page.getByTestId('lg-ctx-paste-group').click();

  // Модель: lg-2 вложена в lg-1; канва: рамка потомка внутри рамки предка.
  await expect
    .poll(async () => (await readArch(page)).groups.find((g) => g.id === 'lg-2')?.parentId)
    .toBe('lg-1');
  const boxes = await page.evaluate(() => {
    const read = (id: string): Box => {
      const el = document.querySelector(`[data-lg-id="${id}"]`)!;
      const node = el.closest('.react-flow__node') as HTMLElement;
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return { outer: read('lg-1'), inner: read('lg-2') };
  });
  expect(boxes.inner.x).toBeGreaterThanOrEqual(boxes.outer.x);
  expect(boxes.inner.y).toBeGreaterThanOrEqual(boxes.outer.y);
  expect(boxes.inner.x + boxes.inner.width).toBeLessThanOrEqual(boxes.outer.x + boxes.outer.width);
  expect(boxes.inner.y + boxes.inner.height).toBeLessThanOrEqual(boxes.outer.y + boxes.outer.height);

  // Ctrl+Z возвращает ЛГ-2 на верхний уровень.
  await page.keyboard.press('Control+z');
  await expect
    .poll(async () => (await readArch(page)).groups.find((g) => g.id === 'lg-2')?.parentId)
    .toBeUndefined();
});

test('вставка на канву: ЛГ выносится на верхний уровень, ДБ — вне ЛГ', async ({ page }) => {
  // ЛГ-2 из блока восприятия, вложенная в ЛГ-1.
  await page.locator('.react-flow__node[data-id="blk-perc"]').click();
  await page.getByTestId('lg-menu').click();
  await page.getByTestId('lg-create-selected').click();
  await page.getByTestId('lg-name-input').fill('Восприятие');
  await page.getByTestId('lg-apply').click();
  await page.getByTestId('lg-chip-lg-2').click({ button: 'right' });
  await page.getByTestId('lg-ctx-cut-group').click();
  await page.getByTestId('lg-chip-lg-1').click({ button: 'right' });
  await page.getByTestId('lg-ctx-paste-group').click();
  await expect(page.getByTestId('lg-chip-lg-2')).toBeVisible();

  // Вырезание вложенной ЛГ-2 и вставка на канву — верхний уровень.
  // Правый клик — НАД рамкой периметра (внутри рамки открылось бы меню ЛГ,
  // под рамкой — за пределами канвы).
  await page.getByTestId('lg-chip-lg-2').click({ button: 'right' });
  await page.getByTestId('lg-ctx-cut-group').click();
  const panePoint = await page.evaluate(() => {
    const perimeter = document
      .querySelector('.react-flow__node[data-id="__perimeter"]')!
      .getBoundingClientRect();
    const pane = document.querySelector('.react-flow__pane')!.getBoundingClientRect();
    return {
      x: Math.min(perimeter.x + 200, pane.right - 60),
      y: Math.max(perimeter.y - 40, pane.top + 10),
    };
  });
  await page.locator('.react-flow__pane').click({ button: 'right', position: panePoint });
  await expect(page.getByTestId('canvas-context-menu')).toBeVisible();
  await page.getByTestId('lg-ctx-paste-group-root').click();
  await expect
    .poll(async () => (await readArch(page)).groups.find((g) => g.id === 'lg-2')?.parentId)
    .toBeUndefined();

  // ДБ: вырезание члена ЛГ и вставка на канву — вне ЛГ.
  await page.locator('.react-flow__node[data-id="blk-plan"]').click({ button: 'right' });
  await page.getByTestId('lg-ctx-cut-blocks').click();
  await page.locator('.react-flow__pane').click({ button: 'right', position: panePoint });
  await page.getByTestId('lg-ctx-paste-blocks-root').click();
  await expect.poll(() => groupOf(page, 'blk-plan')).toBeUndefined();
});

test('клавиатурные операции: Ctrl+X выделяет в буфер, Ctrl+V вставляет в выбранную ЛГ', async ({ page }) => {
  // Мультивыбор и Ctrl+X (физическая клавиша — независимо от раскладки).
  await page.locator('.react-flow__node[data-id="blk-perc"]').click();
  await page.locator('.react-flow__node[data-id="blk-link"]').click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+KeyX');

  // Выбор ЛГ-1 кликом по плашке и Ctrl+V.
  await page.getByTestId('lg-chip-lg-1').click();
  await page.keyboard.press('Control+KeyV');
  await expect.poll(() => groupOf(page, 'blk-perc')).toBe('lg-1');
  await expect.poll(() => groupOf(page, 'blk-link')).toBe('lg-1');
  await expect(page.getByTestId('lg-chip-lg-1')).toContainText('(4)');
});
