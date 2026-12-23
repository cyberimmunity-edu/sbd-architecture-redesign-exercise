/**
 * Acceptance tests for long canvas labels (Issue #36 / spec 016).
 * The domain test also verifies the existing measured-size -> LG-frame
 * geometry pipeline without changing Canvas.tsx or the layout engine.
 *
 * AC-3 — отсутствие перекрытий узлов и рамок после переноса (тест
 * «перенос не создаёт перекрытий…»); AC-6 — граничные случаи названия
 * (тест «граничные случаи названия не ломают компоновку…»).
 */
import { expect, test, type Page } from '@playwright/test';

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
 * AC-3 (связи и маркеры): каждый путь привязан к границам узлов-концов
 * (начало — граница источника с учётом порта ~3px, конец со стрелкой-
 * маркером — граница цели, допуск 5px) и не проходит под ЧУЖИМИ доменами
 * и внешними системами (глубже 1.5px). Рамка периметра содержит всю
 * диаграмму, рамка ЛГ — пути связей своих членов: они исключаются из
 * проверки прохождения (вложенность по дизайну), их перекрытие с узлами
 * ловит assertNoOverlaps. Конвейер трассировки укладывает конечные точки
 * за несколько кадров после перемера узлов — проверка ждёт стабилизации.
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

async function checkEdgesAnchoredAndClear(page: Page): Promise<void> {
  const edges = await collectEdges(page);
  expect(edges.length).toBeGreaterThan(0);
  const boxes = await collectBoxes(page);
  for (const edge of edges) {
    expect(edge.hasMarker, `маркер связи ${edge.id} потерян`).toBe(true);
    // Якорь конца пути: бокс с минимальным расстоянием до границы, при
    // равных — не-рамка (член ЛГ ближе к концу пути, чем рамка вокруг).
    const anchors: Array<string | null> = [];
    for (const idx of [0, edge.pts.length - 1] as const) {
      const [px, py] = edge.pts[idx];
      const near = boxes
        .filter((b) => distToBoundary(px, py, b) <= 5)
        .sort((a, b) => distToBoundary(px, py, a) - distToBoundary(px, py, b));
      const picked =
        near.find((b) => !b.id.startsWith('lg-') && b.id !== PERIMETER_ID) ?? near[0] ?? null;
      anchors.push(picked ? picked.id : null);
    }
    const [first, last] = anchors;
    expect(first, `связь ${edge.id}: конец пути не на границе ни одного узла`).not.toBeNull();
    expect(last, `связь ${edge.id}: конец пути не на границе ни одного узла`).not.toBeNull();
    expect(first, `связь ${edge.id} соединяет узел сам с собой`).not.toBe(last);
    for (const [px, py] of edge.pts.slice(1, -1)) {
      for (const b of boxes) {
        if (b.id === first || b.id === last) continue;
        if (b.id === PERIMETER_ID) continue;
        if (b.id.startsWith('lg-') && LG1_MEMBERS.includes(first ?? '')) continue;
        if (b.id.startsWith('lg-') && LG1_MEMBERS.includes(last ?? '')) continue;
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
