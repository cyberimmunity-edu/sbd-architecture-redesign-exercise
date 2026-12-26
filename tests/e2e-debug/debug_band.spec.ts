import { test } from '@playwright/test';
test.use({ viewport: { width: 1280, height: 960 } });
test('debug band box', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  const path = require('node:path');
  await page.getByTestId('file-state').setInputFiles(path.resolve(__dirname, '../fixtures/vessel-full/state.yaml'));
  await page.getByTestId('mode-sequence').click();
  await page.getByTestId('seq-create').click();
  // dragDomain radio 0.35, ota 0.6, nav 0.8 как в тесте
  for (const [id, fr] of [['blk-radio', 0.35], ['blk-ota', 0.6], ['blk-nav', 0.8]] as const) {
    const box = (await page.getByTestId('seq-canvas').boundingBox())!;
    const x = Math.max(80, Math.min(Math.round(box.width * fr), box.width - 60));
    const y = Math.min(Math.round(box.height * 0.4), box.height - 80);
    const dt = await page.evaluateHandle((v) => { const d = new DataTransfer(); d.setData('text/plain', `skib-domain:${v}`); return d; }, id);
    const card = page.locator(`[data-testid="seq-domain-card-${id}"]`);
    await card.dispatchEvent('dragstart', { dataTransfer: dt });
    await page.getByTestId('seq-canvas').dispatchEvent('dragover', { dataTransfer: dt, clientX: Math.round(box.x + x), clientY: Math.round(box.y + y) });
    await page.getByTestId('seq-canvas').dispatchEvent('drop', { dataTransfer: dt, clientX: Math.round(box.x + x), clientY: Math.round(box.y + y) });
    await card.dispatchEvent('dragend', { dataTransfer: dt });
  }
  const band = await page.getByTestId('seq-lifeline-band-blk-nav').boundingBox();
  const header = await page.getByTestId('seq-lifeline-header-blk-nav').boundingBox();
  console.log('BAND:', JSON.stringify(band));
  console.log('HEADER:', JSON.stringify(header));
});
