import { chromium } from 'playwright';

const port = process.env.PORT ?? '3100';

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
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

  const sel = () => page.evaluate(() => document.querySelectorAll('.react-flow__node.selected').length);
  const lasso = async () => {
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
  };

  const paneBox = await page.locator('.react-flow__pane').boundingBox();
  const lgBox = await page.locator('[data-lg-id="lg-1"]').boundingBox();
  const inside = {
    x: lgBox.x + lgBox.width - 12 - paneBox.x,
    y: lgBox.y + lgBox.height - 8 - paneBox.y,
  };

  // Вариант A: лассо → правый клик по канве внутри lg-1 (без первого меню).
  await lasso();
  console.log('A after lasso:', await sel());
  await page.locator('.react-flow__pane').click({ button: 'right', position: inside });
  const menuA = await page.evaluate(() => {
    const menu = document.querySelector('[data-testid="canvas-context-menu"]');
    return menu ? menu.textContent.slice(0, 120) : 'none';
  });
  console.log('A menu:', menuA, '| selected:', await sel());
  await page.keyboard.press('Escape');

  // Вариант B: лассо → Escape? нет — правый клик по ПЕРИМЕТРУ (вне lg-1).
  await lasso();
  console.log('B after lasso:', await sel());
  const perimBox = await page.evaluate(() => {
    const r = document.querySelector('.react-flow__node[data-id="__perimeter"]').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  await page.locator('.react-flow__pane').click({
    button: 'right',
    position: { x: perimBox.x + 40 - paneBox.x, y: perimBox.y - 30 - paneBox.y },
  });
  const menuB = await page.evaluate(() => {
    const menu = document.querySelector('[data-testid="canvas-context-menu"]');
    return menu ? menu.textContent.slice(0, 120) : 'none';
  });
  console.log('B menu:', menuB, '| selected:', await sel());
  await page.keyboard.press('Escape');

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
