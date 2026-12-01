import { chromium } from 'playwright';

const port = process.env.PORT ?? '3100';

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('[err]', m.text().slice(0, 200)); });
  await page.goto(`http://localhost:${port}/`);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  for (let i = 0; i < 40; i += 1) {
    if ((await page.locator('.react-flow__node').count()) === 8) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(1200);
  await page.getByTestId('toggle-box-select').click();
  const boxes = await page.evaluate(() => {
    const read = (id) => {
      const r = document.querySelector(`[data-block-id="${id}"]`).closest('.react-flow__node').getBoundingClientRect();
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
  const sel = () => page.evaluate(() => document.querySelectorAll('.react-flow__node.selected').length);
  console.log('after lasso selected:', await sel());

  const nb = await page.locator('.react-flow__node[data-id="blk-perc"]').boundingBox();
  await page.mouse.click(nb.x + nb.width / 2, nb.y + nb.height / 2, { button: 'right' });
  console.log('menu after right-click:', await page.getByTestId('canvas-context-menu').count(),
    'cut-label:', await page.getByTestId('lg-ctx-cut-blocks').textContent().catch(() => 'none'));
  await page.keyboard.press('Escape');
  console.log('after escape selected:', await sel(), 'menu:', await page.getByTestId('canvas-context-menu').count());

  const paneBox = await page.locator('.react-flow__pane').boundingBox();
  const lgBox = await page.locator('[data-lg-id="lg-1"]').boundingBox();
  const inside = {
    x: lgBox.x + lgBox.width - 12 - paneBox.x,
    y: lgBox.y + lgBox.height - 8 - paneBox.y,
  };
  await page.locator('.react-flow__pane').click({ button: 'right', position: inside });
  const menuTexts = await page.evaluate(() => {
    const menu = document.querySelector('[data-testid="canvas-context-menu"]');
    return menu ? [...menu.querySelectorAll('button')].map((b) => b.textContent) : [];
  });
  console.log('second menu items:', JSON.stringify(menuTexts));
  console.log('selected after second:', await sel());
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
