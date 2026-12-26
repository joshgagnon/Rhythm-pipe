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
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const move = async (x, y = 500) => { await touch('touchMove', [x, y, 1]); await frame(); };
  assert.equal(await page.evaluate(() => game.sim.t), 0, 'waits for the player');
  await touch('touchStart', [200, 500, 1]);
  assert.deepEqual(await read(), { dir: 0, grab: null }, 'touching alone does not steer');
  await move(206);
  assert.equal((await read()).dir, 0, 'inside the dead zone');
  await move(225);
  assert.equal((await read()).dir, 1);
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => game.sim.t > 0), 'sliding right drops in');
  await move(360);
  await move(300);
  assert.equal((await read()).dir, -1, 'after a long slide, coming back reverses quickly');
  await move(320);
  assert.equal((await read()).dir, 0, 'the middle lets go');
  await touch('touchEnd');
  assert.deepEqual(await read(), { dir: 0, grab: null });
  // A flick out and back delivered as one merged event.
  await page.evaluate(() => {
    const el = document.getElementById('touch');
    const at = (type, x, merged = []) => {
      const e = new PointerEvent(type, { pointerId: 50, clientX: x, clientY: 500, bubbles: true });
      e.getCoalescedEvents = () => merged.map((m) => ({ clientX: m, clientY: 500 }));
      el.dispatchEvent(e);
    };
    at('pointerdown', 200);
    at('pointermove', 300, [240, 360, 300]);
  });
  assert.equal((await read()).dir, -1, 'merged moves are replayed');
  await page.evaluate(() => game.input.clear());
  await page.evaluate(() => { const { sim } = game; sim.side = 1; sim.s = 8.28; sim.v = 14; sim.launch('perfect'); });
  await page.waitForTimeout(150);
  const box = await page.locator('[data-grab=melon]').boundingBox();
  const G = [box.x + box.width / 2, box.y + box.height / 2, 3];
  const L = [40, 560, 1];
  await touch('touchStart', [80, 560, 1]);
  await touch('touchMove', L);
  await frame();
  await touch('touchStart', L, G);
  assert.deepEqual(await read(), { dir: -1, grab: 'melon' }, 'spin and grab together');
  await touch('touchEnd');
  assert.deepEqual(await read(), { dir: 0, grab: null });
  console.log('touch ok');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
