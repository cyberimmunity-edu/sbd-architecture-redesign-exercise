/**
 * Acceptance tests for long canvas labels (Issue #36 / spec 016).
 * The domain test also verifies the existing measured-size -> LG-frame
 * geometry pipeline without changing Canvas.tsx or the layout engine.
 *
 * AC-3 — отсутствие перекрытий узлов/рамок и привязка связей к своим
 * source/target после переноса (тест «перенос не создаёт перекрытий…»);
 * AC-6 — граничные случаи названия (тест «граничные случаи названия не
 * ломают компоновку…»); переключение wrap → ellipsis → wrap без
 * перезагрузки (регрессия); AC-5 — accessibility tree и клавиатурная
 * навигация (тест «полное название в accessibility tree…»).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Рамка периметра — узел канвы __perimeter; содержит все узлы (не дефект). */
const PERIMETER_ID = '__perimeter';
/** Члены ЛГ из демо-проекта «Робот» (content.ts): планировщик и привод. */
const LG1_MEMBERS = ['blk-plan', 'blk-drive'];

interface Box { id: string; x: number; y: number; w: number; h: number }

/** Прямоугольники всех узлов канвы (домены, внешние, рамки ЛГ и периметра). */
async function collectBoxes(page: Page): Promise<Box[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.react-flow__node')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-id') ?? '',
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
      };
    }),
  );
}

/** Содержит ли бокс `outer` бокс `inner` целиком (допуск 1px на субпиксели). */
function contains(outer: Box, inner: Box): boolean {
  return (
    inner.x >= outer.x - 1 &&
    inner.x + inner.w <= outer.x + outer.w + 1 &&
    inner.y >= outer.y - 1 &&
    inner.y + inner.h <= outer.y + outer.h + 1
  );
}

/**
 * AC-3: ни одна пара узлов не пересекается. Исключения — вложенность:
 * периметр содержит все узлы, рамка ЛГ содержит своих членов. Пересечение
 * рамки с чужим узлом или рамкой, двух доменов — дефект компоновки.
 */
async function assertNoOverlaps(page: Page): Promise<void> {
  const boxes = await collectBoxes(page);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      const intersects =
        a.x + 1 < b.x + b.w && a.x + a.w - 1 > b.x && a.y + 1 < b.y + b.h && a.y + a.h - 1 > b.y;
      if (!intersects) continue;
      if (a.id === PERIMETER_ID && contains(a, b)) continue;
      if (b.id === PERIMETER_ID && contains(b, a)) continue;
      if (a.id.startsWith('lg-') && LG1_MEMBERS.includes(b.id) && contains(a, b)) continue;
      if (b.id.startsWith('lg-') && LG1_MEMBERS.includes(a.id) && contains(b, a)) continue;
      throw new Error(
        `перекрытие узлов (AC-3): ${a.id} (${Math.round(a.w)}x${Math.round(a.h)}) × ` +
          `${b.id} (${Math.round(b.w)}x${Math.round(b.h)})`,
      );
    }
  }
}

/** Расстояние точки до ГРАНИЦЫ бокса: снаружи — отступ, внутри — глубина. */
function distToBoundary(px: number, py: number, b: Box): number {
  const dx = Math.max(b.x - px, px - (b.x + b.w), 0);
  const dy = Math.max(b.y - py, py - (b.y + b.h), 0);
  const outside = Math.max(dx, dy);
  if (outside > 0) return outside;
  return Math.min(px - b.x, b.x + b.w - px, py - b.y, b.y + b.h - py);
}

/** Сэмплы пути связи в ЭКРАННЫХ координатах (getScreenCTM) + маркер. */
interface EdgeProbe {
  id: string;
  hasMarker: boolean;
  pts: Array<[number, number]>;
}

/**
 * Пути всех видимых связей: 40 сэмплов каждого пути, переведённых в
 * экранные координаты через getScreenCTM (getPointAtLength работает в
 * пространстве SVG с учётом pan/zoom — сравнивать с getBoundingClientRect
 * узлов можно только после преобразования).
 */
async function collectEdges(page: Page): Promise<EdgeProbe[]> {
  return page.evaluate(() => {
    const out: Array<{ id: string; hasMarker: boolean; pts: Array<[number, number]> }> = [];
    for (const e of document.querySelectorAll('.react-flow__edge')) {
      const path = e.querySelector('path.react-flow__edge-path') as SVGPathElement | null;
      const ctm = path?.getScreenCTM();
      if (!path || !ctm) continue;
      const toScreen = (p: DOMPointInit): [number, number] => {
        const q = new DOMPoint(p.x ?? 0, p.y ?? 0).matrixTransform(ctm);
        return [q.x, q.y];
      };
      const len = path.getTotalLength();
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 40; i += 1) {
        pts.push(toScreen(path.getPointAtLength((len * i) / 40)));
      }
      out.push({
        id: e.getAttribute('data-id') ?? '',
        hasMarker: path.getAttribute('marker-end') !== null,
        pts,
      });
    }
    return out;
  });
}

/**
 * AC-3 (связи и маркеры): каждый путь привязан к границам СВОИХ узлов-
 * концов — ожидаемых source/target из модели проекта (localStorage
 * skib-lab-state-v1, автосохранение Ф-22): начало пути — граница источника,
 * конец со стрелкой-маркером — граница цели (допуск 5px на порт ~3px),
 * состав связей канвы совпадает с моделью; путь не проходит под ЧУЖИМИ
 * доменами и внешними системами (глубже 1.5px). Рамка периметра содержит
 * всю диаграмму, рамка ЛГ — пути связей своих членов: они исключаются из
 * проверки прохождения (вложенность по дизайну), их перекрытие с узлами
 * ловит assertNoOverlaps. Конвейер трассировки укладывает конечные точки
 * за несколько кадров после перемера узлов — проверка ждёт стабилизации.
 * В этих тестах демо-проект полностью развёрнут: ремап концов на рамки
 * свёрнутых ЛГ (Ф-72) не задействован, концы связей — id блоков модели.
 */
async function assertEdgesAnchoredAndClear(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          await checkEdgesAnchoredAndClear(page);
          return true;
        } catch {
          return false;
        }
      },
      { timeout: 5000 },
    )
    .toBe(true);
  await checkEdgesAnchoredAndClear(page);
}

/** Ожидаемые концы связи из модели проекта: {from, to} по id связи. */
interface ExpectedEdge {
  from: string;
  to: string;
}

/**
 * Модельные концы связей — из автосохранения (Ф-22, ключ
 * skib-lab-state-v1): edges {id, from, to}. Отсутствие сохранения —
 * бросок: assertEdgesAnchoredAndClear перезапустит проверку (poll).
 */
async function collectExpectedEdges(page: Page): Promise<Map<string, ExpectedEdge>> {
  const raw = await page.evaluate(() => window.localStorage.getItem('skib-lab-state-v1'));
  if (!raw) throw new Error('автосохранение модели отсутствует (skib-lab-state-v1)');
  const parsed = JSON.parse(raw) as {
    architecture?: { edges?: Array<ExpectedEdge & { id: string }> };
  };
  const map = new Map<string, ExpectedEdge>();
  for (const e of parsed.architecture?.edges ?? []) map.set(e.id, { from: e.from, to: e.to });
  return map;
}

async function checkEdgesAnchoredAndClear(page: Page): Promise<void> {
  const expected = await collectExpectedEdges(page);
  expect(expected.size, 'модель проекта без связей').toBeGreaterThan(0);
  const boxes = await collectBoxes(page);
  const edges = await collectEdges(page);
  expect(edges.length).toBeGreaterThan(0);
  // Состав связей канвы обязан совпадать с моделью: сверка концов «ближайшим
  // узлом» (без сверки с source/target) пропускала бы связь, привязанную к
  // чужой паре узлов; демо-проект развёрнут полностью — все связи видимы.
  expect(edges.length, 'состав связей канвы не совпадает с моделью проекта (AC-3)').toBe(
    expected.size,
  );
  for (const edge of edges) {
    expect(edge.hasMarker, `маркер связи ${edge.id} потерян`).toBe(true);
    const exp = expected.get(edge.id);
    expect(exp, `связь ${edge.id} отсутствует в модели проекта`).toBeDefined();
    const sourceBox = boxes.find((b) => b.id === exp!.from);
    const targetBox = boxes.find((b) => b.id === exp!.to);
    expect(sourceBox, `узел-источник ${exp!.from} связи ${edge.id} не найден на канве`).toBeDefined();
    expect(targetBox, `узел-цель ${exp!.to} связи ${edge.id} не найден на канве`).toBeDefined();
    // Направление: начало пути — граница ИСТОЧНИКА, конец со стрелкой —
    // граница ЦЕЛИ (допуск 5px — порт-хендл ~3px). Именно сверкой концов с
    // ожидаемыми source/target закрывается пробел «геометрическое касание
    // двух разных узлов, но не их семантических endpoint-ов».
    const [sx, sy] = edge.pts[0];
    const [tx, ty] = edge.pts[edge.pts.length - 1];
    expect(
      distToBoundary(sx, sy, sourceBox!) <= 5,
      `связь ${edge.id}: начало пути не на границе источника ${exp!.from} (AC-3, source/target)`,
    ).toBe(true);
    expect(
      distToBoundary(tx, ty, targetBox!) <= 5,
      `связь ${edge.id}: конец пути не на границе цели ${exp!.to} (AC-3, source/target)`,
    ).toBe(true);
    for (const [px, py] of edge.pts.slice(1, -1)) {
      for (const b of boxes) {
        if (b.id === exp!.from || b.id === exp!.to) continue;
        if (b.id === PERIMETER_ID) continue;
        if (b.id.startsWith('lg-') && LG1_MEMBERS.includes(exp!.from)) continue;
        if (b.id.startsWith('lg-') && LG1_MEMBERS.includes(exp!.to)) continue;
        const covered =
          px > b.x + 1.5 && px < b.x + b.w - 1.5 && py > b.y + 1.5 && py < b.y + b.h - 1.5;
        expect(covered, `связь ${edge.id} проходит под чужим узлом ${b.id} (AC-3)`).toBe(false);
      }
    }
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(9);
});

test('длинное имя домена переносится, узел и рамка ЛГ перемеряются', async ({ page }) => {
  const node = page.locator('.react-flow__node[data-id="blk-plan"]');
  const label = page.getByTestId('domain-label-blk-plan');
  const frame = page.locator('[data-lg-id="lg-1"]');
  const beforeNode = await node.boundingBox();
  const beforeFrame = await frame.boundingBox();
  expect(beforeNode).not.toBeNull();
  expect(beforeFrame).not.toBeNull();

  // Автонумерация Ф-34: инспектор хранит канонический вид «02. …» —
  // проверяем его, а не ввод: сам факт переноса не зависит от префикса.
  const typedName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  const longName = `02. ${typedName}`;
  await node.click();
  await page.locator('#domain-name').fill(typedName);
  await expect(label).toHaveText(longName);
  await expect(label).toHaveAttribute('aria-label', longName);
  await expect(label).toHaveCSS('white-space', 'normal');

  await expect.poll(async () => (await node.boundingBox())?.height ?? 0).toBeGreaterThan(
    beforeNode!.height + 16,
  );
  // Измеренный размер домена должен пройти через существующий pipeline
  // и увеличить рамку логической группы, содержащую этот домен.
  await expect.poll(async () => (await frame.boundingBox())?.height ?? 0).toBeGreaterThan(
    beforeFrame!.height + 16,
  );
  // Кнопка «Декомпозировать» есть в каждом доменном узле — проверяем её
  // внутри выбранного узла, иначе strict mode Playwright видит 4 элемента.
  await expect(node.getByRole('button', { name: 'Декомпозировать' })).toBeVisible();
});

test('длинное имя ЛГ переносится внутри чипа, кнопка сворачивания остаётся доступной', async ({ page }) => {
  const chip = page.getByTestId('lg-chip-lg-1');
  const label = page.getByTestId('lg-label-lg-1');
  const beforeChip = await chip.boundingBox();
  const beforeLabel = await label.boundingBox();
  expect(beforeChip).not.toBeNull();
  expect(beforeLabel).not.toBeNull();

  await chip.dblclick();
  await expect(page.getByTestId('lg-name-input')).toBeVisible();
  // Имя ЛГ урезается лимитом LG_NAME_LIMIT (60) — берём строку в лимите,
  // но гарантированно двустрочную: длинное слово без пробелов переносится.
  const longName = 'ЛогическаяГруппаСОченьДлиннымНазваниемБезРазрывов';
  await page.getByTestId('lg-name-input').fill(longName);
  await page.getByTestId('lg-apply').click();

  await expect(label).toHaveText(longName);
  await expect(label).toHaveAttribute('aria-label', longName);
  await expect(label).toHaveCSS('white-space', 'normal');
  // Перенос состоялся: высота лейбла как минимум удвоилась (вторая строка).
  // Замер на стенде: одна строка text-xs ≈ 6px, после переноса ≈ 12px;
  // сама высота чипа менее показательна — её минимум задают контролы
  // (счётчик, кнопка сворачивания), поэтому проверяем лейбл, а не чип.
  await expect.poll(async () => (await label.boundingBox())?.height ?? 0).toBeGreaterThan(
    beforeLabel!.height * 1.8,
  );
  await expect.poll(async () => (await chip.boundingBox())?.height ?? 0).toBeGreaterThan(
    beforeChip!.height,
  );
  // Кнопка сворачивания ЛГ остаётся видимой и доступной (AC-2).
  await expect(page.getByTestId('lg-toggle-lg-1')).toBeVisible();
});

test('режим ellipsis сохраняет однострочную геометрию для длинных названий', async ({ page }) => {
  await page.getByTestId('canvas-label-mode').click();
  await page.getByTestId('canvas-label-ellipsis').click();

  const node = page.locator('.react-flow__node[data-id="blk-plan"]');
  const label = page.getByTestId('domain-label-blk-plan');
  const beforeNode = await node.boundingBox();
  expect(beforeNode).not.toBeNull();

  await node.click();
  const typedName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  await page.locator('#domain-name').fill(typedName);
  await expect(label).toHaveText(`02. ${typedName}`);
  await expect(label).toHaveCSS('white-space', 'nowrap');
  await expect(label).toHaveCSS('text-overflow', 'ellipsis');
  await expect.poll(async () => (await node.boundingBox())?.height ?? 0).toBeLessThanOrEqual(
    beforeNode!.height + 2,
  );

  const chip = page.getByTestId('lg-chip-lg-1');
  await chip.dblclick();
  await page.getByTestId('lg-name-input').fill('ЛогическаяГруппаСОченьДлиннымНазваниемБезРазрывов');
  await page.getByTestId('lg-apply').click();
  await expect(page.getByTestId('lg-label-lg-1')).toHaveCSS('white-space', 'nowrap');
  await expect(page.getByTestId('lg-label-lg-1')).toHaveCSS('text-overflow', 'ellipsis');
});

test('перенос не создаёт перекрытий узлов, рамок, связей и маркеров (AC-3)', async ({ page }) => {
  // Базовая компоновка демо-проекта уже без перекрытий — фиксируем как
  // предусловие, а не как достижение фичи.
  await assertNoOverlaps(page);
  await assertEdgesAnchoredAndClear(page);

  const node = page.locator('.react-flow__node[data-id="blk-plan"]');
  const label = page.getByTestId('domain-label-blk-plan');
  // Базовая высота — ДО переименования: React Flow применяет измеренный
  // размер быстрее, чем успевает выполниться проверка текста лейбла.
  const before = await node.boundingBox();
  expect(before).not.toBeNull();
  const typedName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  await node.click();
  await page.locator('#domain-name').fill(typedName);
  // Перенос применён: высота узла выросла (канонический вид «02. …»).
  await expect(label).toHaveText(`02. ${typedName}`);
  await expect
    .poll(async () => (await node.boundingBox())?.height ?? 0, { timeout: 5000 })
    .toBeGreaterThan(before!.height + 10);

  // Рост узла внутри рамки ЛГ не выталкивает геометрию на соседей:
  // рамка ЛГ перемеряется, чужие домены/внешние системы не накрываются,
  // связи остаются на границах и не проходят под чужими узлами.
  await assertNoOverlaps(page);
  await assertEdgesAnchoredAndClear(page);

  // Внешние системы тоже переносятся (spec AC-1: «обычных и внешних
  // доменов») — и тоже не создают перекрытий.
  const external = page.locator('.react-flow__node[data-id="ext-ctrl"]');
  const externalLabel = page.getByTestId('domain-label-ext-ctrl');
  await external.click();
  await page.locator('#domain-name').fill('ВнешняяСистемаСОченьДлиннымНазваниемБезПробеловИПереносом');
  await expect(externalLabel).toHaveText(
    'ВнешняяСистемаСОченьДлиннымНазваниемБезПробеловИПереносом',
  );
  await assertNoOverlaps(page);
  await assertEdgesAnchoredAndClear(page);
});

test('граничные случаи названия не ломают компоновку (AC-6)', async ({ page }) => {
  const node = page.locator('.react-flow__node[data-id="blk-plan"]');
  const label = page.getByTestId('domain-label-blk-plan');
  const base = await node.boundingBox();
  expect(base).not.toBeNull();

  // 1. Пустое имя: канонический префикс перенумерации сохраняется («02. »),
  //    компоновка стабильна — узел не растёт, канва жива (9 узлов).
  await node.click();
  await page.locator('#domain-name').fill('');
  await expect(label).toHaveText('02.');
  expect((await node.boundingBox())!.height).toBeLessThanOrEqual(base!.height);
  await expect(page.locator('.react-flow__node')).toHaveCount(9);

  // 2. URL-подобная строка: перенос по символам, ширина узла неизменна —
  //    рост только по вертикали (перенос, а не расширение узла).
  const url = 'https://example.com/very/long/path?query=abcdefghijklmnopqrstuvwxyz';
  await page.locator('#domain-name').fill(url);
  await expect(label).toHaveText(`02. ${url}`);
  await expect(label).toHaveCSS('white-space', 'normal');
  expect((await node.boundingBox())!.width).toBeCloseTo(base!.width, 0);

  // 3. Максимальная длина инспектора (80 символов): ввод обрезается
  //    (slice(0, 80)), канонический префикс добавляется, перенос работает.
  await page.locator('#domain-name').fill('А'.repeat(80));
  await expect(label).toHaveText(`02. ${'А'.repeat(80)}`);
  expect((await node.boundingBox())!.width).toBeCloseTo(base!.width, 0);
  await expect
    .poll(async () => (await node.boundingBox())?.height ?? 0, { timeout: 5000 })
    .toBeGreaterThan(base!.height + 10);

  // 4. Узкий чип ЛГ: длинное имя в лимите LG_NAME_LIMIT (60) не шире
  //    ограничения чипа (maxWidth: min(360px, …)), перенос внутри чипа.
  const chip = page.getByTestId('lg-chip-lg-1');
  await chip.dblclick();
  await page.getByTestId('lg-name-input').fill('Л'.repeat(60));
  await page.getByTestId('lg-apply').click();
  await expect(page.getByTestId('lg-label-lg-1')).toHaveText('Л'.repeat(60));
  const chipBox = await chip.boundingBox();
  expect(chipBox).not.toBeNull();
  expect(chipBox!.width).toBeLessThanOrEqual(361);
  await expect(page.getByTestId('lg-label-lg-1')).toHaveCSS('white-space', 'normal');

  // Граничные случаи целиком не создают перекрытий (AC-3 × AC-6).
  await assertNoOverlaps(page);
});

test('переключение wrap → ellipsis → wrap без перезагрузки восстанавливает геометрию', async ({ page }) => {
  const node = page.locator('.react-flow__node[data-id="blk-plan"]');
  const label = page.getByTestId('domain-label-blk-plan');
  const base = await node.boundingBox();
  expect(base).not.toBeNull();

  // wrap (по умолчанию): длинное название переносится — высота узла растёт.
  const typedName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  await node.click();
  await page.locator('#domain-name').fill(typedName);
  await expect(label).toHaveText(`02. ${typedName}`);
  await expect(label).toHaveCSS('white-space', 'normal');
  await expect
    .poll(async () => (await node.boundingBox())?.height ?? 0, { timeout: 5000 })
    .toBeGreaterThan(base!.height + 10);
  const wrapHeight = (await node.boundingBox())!.height;

  // → ellipsis БЕЗ перезагрузки: одна строка, высота возвращается к
  // однострочной; полный текст сохранён в DOM и в accessibility-имени —
  // сокращение только визуальное.
  await page.getByTestId('canvas-label-mode').click();
  await page.getByTestId('canvas-label-ellipsis').click();
  await expect(label).toHaveCSS('white-space', 'nowrap');
  await expect(label).toHaveCSS('text-overflow', 'ellipsis');
  await expect(label).toHaveText(`02. ${typedName}`);
  await expect(label).toHaveAttribute('aria-label', `02. ${typedName}`);
  await expect
    .poll(async () => (await node.boundingBox())?.height ?? 0, { timeout: 5000 })
    .toBeLessThanOrEqual(base!.height + 2);
  await assertNoOverlaps(page);

  // → wrap БЕЗ перезагрузки: перенос восстанавливается, геометрия
  // возвращается к перенесённому состоянию, наложений и расхождений связей
  // нет — переключение режима не теряет выбор и состояние канвы.
  await page.getByTestId('canvas-label-mode').click();
  await page.getByTestId('canvas-label-wrap').click();
  await expect(label).toHaveCSS('white-space', 'normal');
  await expect(label).toHaveText(`02. ${typedName}`);
  await expect
    .poll(async () => (await node.boundingBox())?.height ?? 0, { timeout: 5000 })
    .toBeGreaterThan(base!.height + 10);
  await expect
    .poll(async () => Math.abs(((await node.boundingBox())?.height ?? 0) - wrapHeight), {
      timeout: 5000,
    })
    .toBeLessThanOrEqual(2);
  await assertNoOverlaps(page);
  await assertEdgesAnchoredAndClear(page);
});

/**
 * Регрессия issue #57 (CI run #138): после выбора пункта меню закрытый
 * контент ещё ~150мс жил в Radix Presence (exit-анимация) со слушателем
 * pointerdown-outside своего DismissableLayer — при быстром повторном
 * клике по триггеру этот слушатель успевал закрыть только что открытое
 * меню, пункт не появлялся (wrap → ellipsis → wrap падал по таймауту).
 * Плотный цикл переоткрытий без перезагрузки ловит гонку: до фикса
 * закрывающийся слой «проглатывал» каждое второе открытие.
 */
test('меню режимов переоткрывается плотным циклом без «проглатывания» клика триггера (регрессия #57)', async ({ page }) => {
  const trigger = page.getByTestId('canvas-label-mode');
  const label = page.getByTestId('domain-label-blk-plan');

  // 8 чередующихся циклов: открытие меню, обязательная проверка видимости
  // пункта ДО клика (ловит именно потерю открытия), выбор, применение режима.
  for (let i = 0; i < 8; i += 1) {
    const target = i % 2 === 0 ? 'canvas-label-ellipsis' : 'canvas-label-wrap';
    const expected = i % 2 === 0 ? 'nowrap' : 'normal';

    await trigger.click();
    const item = page.getByTestId(target);
    await expect(item).toBeVisible({ timeout: 5000 });
    await item.click();
    await expect(label).toHaveCSS('white-space', expected, { timeout: 5000 });
  }

  // Финальное состояние — wrap: режим восстанавливается, текст узла цел.
  await expect(label).toHaveCSS('white-space', 'normal');
});

test('полное название в accessibility tree, контролы достижимы с клавиатуры (AC-5)', async ({ page }) => {
  const node = page.locator('.react-flow__node[data-id="blk-plan"]');
  const label = page.getByTestId('domain-label-blk-plan');

  const typedName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  await node.click();
  await page.locator('#domain-name').fill(typedName);
  const fullName = `02. ${typedName}`;
  await expect(label).toHaveText(fullName);

  // Accessibility tree канвы: полное длинное имя присутствует как доступное
  // имя лейбла узла — без выбора элемента и без tooltip (AC-5).
  const snapshot = await page.locator('.react-flow').ariaSnapshot();
  expect(snapshot, 'полное название отсутствует в accessibility tree канвы').toContain(fullName);

  // Клавиатурная навигация: фокус достижим по Tab от начала страницы,
  // проверяется фактической цепочкой Tab, а не только наличием aria-label.
  const tabUntilFocused = async (target: Locator, maxSteps: number): Promise<number> => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (let i = 1; i <= maxSteps; i += 1) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((el) => el === document.activeElement)) return i;
    }
    return -1;
  };

  // 1. Настройка «Названия на канве» в тулбаре.
  const modeBtn = page.getByTestId('canvas-label-mode');
  const toMode = await tabUntilFocused(modeBtn, 150);
  expect(toMode, 'кнопка «Названия на канве» недостижима с клавиатуры (AC-5)').toBeGreaterThan(0);

  // 2. Переключение режима ТОЛЬКО с клавиатуры: Enter открывает меню,
  //    стрелки ведут по пунктам, Enter выбирает.
  await page.keyboard.press('Enter');
  const ellipsisItem = page.getByTestId('canvas-label-ellipsis');
  await expect(ellipsisItem).toBeVisible();
  for (let i = 0; i < 3; i += 1) {
    if (await ellipsisItem.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('ArrowDown');
  }
  await expect(ellipsisItem).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(label).toHaveCSS('white-space', 'nowrap');

  // 3. Возврат в wrap с клавиатуры: Radix возвращает фокус на триггер.
  await expect(modeBtn).toBeFocused();
  await page.keyboard.press('Enter');
  const wrapItem = page.getByTestId('canvas-label-wrap');
  for (let i = 0; i < 3; i += 1) {
    if (await wrapItem.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('ArrowDown');
  }
  await expect(wrapItem).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(label).toHaveCSS('white-space', 'normal');

  // 4. Кнопка узла «Декомпозировать» тоже в Tab-порядке (AC-5: перенос не
  //    скрывает кнопки — AC-2 × AC-5, клавиатурная часть issue AC-2).
  const decompose = node.getByRole('button', { name: 'Декомпозировать' });
  const toDecompose = await tabUntilFocused(decompose, 300);
  expect(toDecompose, 'кнопка «Декомпозировать» недостижима с клавиатуры (AC-5)').toBeGreaterThan(0);
});
