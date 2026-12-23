/**
 * Acceptance tests for long canvas labels (Issue #36 / spec 016).
 * The domain test also verifies the existing measured-size -> LG-frame
 * geometry pipeline without changing Canvas.tsx or the layout engine.
 */
import { expect, test } from '@playwright/test';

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
