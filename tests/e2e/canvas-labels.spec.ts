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

  const longName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  await node.click();
  await page.locator('#domain-name').fill(longName);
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
  await expect(page.getByRole('button', { name: 'Декомпозировать' })).toBeVisible();
});

test('длинное имя ЛГ переносится внутри чипа, кнопка сворачивания остаётся доступной', async ({ page }) => {
  const chip = page.getByTestId('lg-chip-lg-1');
  const label = page.getByTestId('lg-label-lg-1');
  const before = await chip.boundingBox();
  expect(before).not.toBeNull();

  await chip.dblclick();
  await expect(page.getByTestId('lg-name-input')).toBeVisible();
  const longName = 'ЛогическаяГруппаСОченьДлиннымНазванием'.repeat(2);
  await page.getByTestId('lg-name-input').fill(longName);
  await page.getByTestId('lg-apply').click();

  await expect(label).toHaveText(longName);
  await expect(label).toHaveAttribute('aria-label', longName);
  await expect(label).toHaveCSS('white-space', 'normal');
  await expect.poll(async () => (await chip.boundingBox())?.height ?? 0).toBeGreaterThan(
    before!.height + 8,
  );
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
  const longName = 'ДлинноеНазваниеБезПробелов'.repeat(3);
  await page.locator('#domain-name').fill(longName);
  await expect(label).toHaveText(longName);
  await expect(label).toHaveCSS('white-space', 'nowrap');
  await expect(label).toHaveCSS('text-overflow', 'ellipsis');
  await expect.poll(async () => (await node.boundingBox())?.height ?? 0).toBeLessThanOrEqual(
    beforeNode!.height + 2,
  );

  const chip = page.getByTestId('lg-chip-lg-1');
  await chip.dblclick();
  await page.getByTestId('lg-name-input').fill('ЛогическаяГруппаСОченьДлиннымНазванием'.repeat(2));
  await page.getByTestId('lg-apply').click();
  await expect(page.getByTestId('lg-label-lg-1')).toHaveCSS('white-space', 'nowrap');
  await expect(page.getByTestId('lg-label-lg-1')).toHaveCSS('text-overflow', 'ellipsis');
});
