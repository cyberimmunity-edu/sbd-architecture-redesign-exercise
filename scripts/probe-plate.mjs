import { chromium } from 'playwright';

const port = process.env.PORT ?? '3100';

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (err) => console.log('[pageerror]', String(err).slice(0, 400)));
  await page.goto(`http://localhost:${port}/`);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.getByTestId('demo-project').click();
  await page.getByTestId('demo-robot').click();
  for (let i = 0; i < 40; i += 1) {
    const n = await page.locator('.react-flow__node').count();
    if (n === 8) break;
    await page.waitForTimeout(250);
  }
  console.log('nodes:', await page.locator('.react-flow__node').count());
  await page.waitForTimeout(1200);

  await page.getByTestId('toggle-box-select').click();
  const boxes = await page.evaluate(() => {
    const read = (id) => {
      const el = document.querySelector(`[data-block-id="${id}"]`);
      const node = el.closest('.react-flow__node');
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return [read('blk-perc'), read('blk-link')];
  });
  console.log('boxes:', JSON.stringify(boxes));
  const left = Math.min(...boxes.map((b) => b.x)) - 24;
  const top = Math.min(...boxes.map((b) => b.y)) - 24;
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + 24;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 24;
  await page.mouse.move(left, top);
  await page.mouse.down();
  await page.mouse.move(right, bottom, { steps: 8 });
  await page.mouse.up();
  console.log('selected count:', await page.locator('.react-flow__node.selected').count());

  const probe = await page.evaluate(() => {
    const node = document.querySelector('.react-flow__node[data-id="blk-perc"]');
    const r = node.getBoundingClientRect();
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const topEl = document.elementFromPoint(cx, cy);
    const selections = [...document.querySelectorAll('.react-flow__selection')].map((el) => {
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { rect: { x: b.x, y: b.y, w: b.width, h: b.height }, pe: s.pointerEvents, display: s.display };
    });
    return {
      nodeRect: { x: r.x, y: r.y, w: r.width, h: r.height },
      topAtNodeCenter: topEl ? `${topEl.tagName}.${String(topEl.className).split(' ').slice(0, 4).join('.')}` : null,
      selections,
    };
  });
  console.log(JSON.stringify(probe, null, 2));

  try {
    await page.locator('.react-flow__node[data-id="blk-perc"]').click({ button: 'right', timeout: 5000 });
    console.log('right-click: OK');
  } catch (e) {
    console.log('right-click FAILED:', String(e).split('\n').slice(0, 6).join('\n'));
  }
  console.log('menu count:', await page.getByTestId('canvas-context-menu').count());
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
