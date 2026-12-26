// Drives the page with real multi-touch and checks what the game reads:
//   npm start &  node tools/touch.cjs
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined })).newPage();
  await page.goto('http://localhost:8080/?debug');
  await page.tap('#play');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const read = () => page.evaluate(() => game.input.read());
  const L = [60, 600, 1], R = [330, 600, 2];
  await touch('touchStart', L);
  assert.deepEqual(await read(), { dir: -1, grab: null });
  await touch('touchStart', L, R);
  assert.equal((await read()).dir, 1, 'latest finger wins');
  await touch('touchEnd', R); // the points listed are the ones lifted
  assert.equal((await read()).dir, -1, 'falls back to the finger still down');
  await touch('touchMove', [300, 600, 1]);
  assert.equal((await read()).dir, 1, 'sliding across switches side');
  await touch('touchEnd');
  assert.deepEqual(await read(), { dir: 0, grab: null });
  await page.evaluate(() => { const { sim } = game; sim.side = 1; sim.s = 8.28; sim.v = 14; sim.launch('perfect'); });
  await page.waitForTimeout(150);
  const box = await page.locator('[data-grab=melon]').boundingBox();
  const G = [box.x + box.width / 2, box.y + box.height / 2, 3];
  await touch('touchStart', L);
  await touch('touchStart', L, G);
  assert.deepEqual(await read(), { dir: -1, grab: 'melon' }, 'spin and grab together');
  await touch('touchEnd');
  assert.deepEqual(await read(), { dir: 0, grab: null });
  console.log('touch ok');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
