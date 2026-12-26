// Drives the page with real multi-touch and checks what the game reads:
//   npm start &  node tools/touch.cjs
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined })).newPage();
  await page.goto(process.env.GAME || 'http://localhost:8080/?debug');
  if (await page.locator('#play').isHidden()) throw new Error(`Renderer failed: ${await page.evaluate(() => import('./src/renderer.js').then((m) => { new m.Renderer(document.createElement('canvas')); }).catch((e) => e.message))}`);
  // Input only: software rendering is slow enough to turn taps into holds.
  await page.evaluate(() => { game.renderer.draw = () => {}; });
  await page.tap('#play');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const read = () => page.evaluate(() => game.input.read(game.sim));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const move = async (x, y = 500) => { await touch('touchMove', [x, y, 1]); await frame(); };
  assert.equal(await page.evaluate(() => game.sim.t), 0, 'waits for the player');
  await touch('touchStart', [200, 500, 1]);
  assert.deepEqual(await read(), { dir: 0, grab: null }, 'touching alone does not steer');
  await move(205);
  assert.equal((await read()).dir, 0, 'inside the dead zone');
  await move(225);
  assert.equal((await read()).dir, 1);
  await move(320);
  assert.equal((await read()).dir, 1);
  await move(306);
  assert.equal((await read()).dir, 0, 'after a long slide, a short one back lets go');
  await move(297);
  assert.equal((await read()).dir, -1, 'and a little more switches sides');
  await move(320);
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => game.sim.t > 0), 'sliding starts the run');
  await touch('touchEnd');
  const stick = () => page.evaluate(() => { const b = document.getElementById('stick').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round); });
  await frame();
  assert.deepEqual(await read(), { dir: 0, grab: null });
  assert.deepEqual(await stick(), [200, 500], 'the stick stays where it was placed');
  await touch('touchStart', [120, 420, 1]);
  await frame();
  assert.deepEqual(await stick(), [120, 420], 'and moves to the next touch');
  await touch('touchEnd');

  const launch = async () => {
    await page.evaluate(() => { const { sim } = game; sim.mode = 'ride'; sim.side = 1; sim.s = 8.28; sim.v = 14; sim.launch('perfect'); });
    await frame();
  };
  const tap = async (x, y = 500) => { await touch('touchStart', [x, y, 1]); await touch('touchEnd'); await frame(); };
  await launch();
  await tap(200);
  assert.deepEqual(await read(), { dir: 0, grab: 'indy' }, 'one thumb: tap grabs');
  await tap(200);
  assert.equal((await read()).grab, 'melon', 'the next tap changes grab');
  await page.waitForTimeout(600);
  assert.equal((await read()).grab, null, 'a tap lets go by itself');
  await launch();
  await touch('touchStart', [200, 500, 1]);
  await move(150);
  assert.deepEqual(await read(), { dir: -1, grab: null }, 'sliding spins without grabbing');
  await touch('touchStart', [150, 500, 1], [320, 300, 2]);
  await page.waitForTimeout(600);
  assert.equal((await read()).dir, -1, 'spin continues');
  assert.ok((await read()).grab, 'a second finger held down keeps the grab');
  assert.deepEqual(await stick(), [200, 500], 'and does not move the stick');
  await touch('touchEnd');
  await frame();
  assert.equal((await read()).dir, 0);

  // Lifting the thumb just before the lip: in the air by the very next frame.
  await touch('touchStart', [200, 500, 1]);
  await move(230);
  const jump = await page.evaluate(() => new Promise((done) => {
    const { sim, input } = game;
    sim.reset();
    Object.assign(sim, { v: 20, dir: 1 });
    while (!(sim.predict()?.lip && sim.predict().t <= 0.05)) sim.step({ dir: 1, grab: null });
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: input.stick.id }));
    requestAnimationFrame(() => requestAnimationFrame(() => done([sim.mode, sim.pop])));
  }));
  assert.equal(jump[0], 'air');
  assert.notEqual(jump[1], 'early');
  await touch('touchEnd');

  // Upgrades: a busy thumb cannot pick by accident, a tap picks, and the run waits to be steered.
  await page.evaluate(() => {
    const { sim } = game;
    sim.reset(5);
    Object.assign(sim, { choices: ['wide', 'gun', 'hang'], t: 9, z: 80, s: 8.28, v: -8, side: 1 });
  });
  await frame();
  assert.equal(await page.locator('#cards button').count(), 3);
  const card = await page.locator('#cards button').first().boundingBox();
  await tap(card.x + 60, card.y + 40);
  assert.ok(await page.evaluate(() => game.sim.choices), 'too soon to be deliberate');
  await page.waitForTimeout(600);
  const width = await page.evaluate(() => game.sim.c.flatHalf);
  await page.tap('#cards button');
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => [game.sim.t, game.sim.levels.wide, game.sim.c.flatHalf, document.getElementById('hint').textContent]);
  assert.equal(after[0], 9, 'still frozen');
  assert.equal(after[1], 1);
  assert.ok(after[2] > width, 'the pipe grew');
  assert.equal(after[3], 'Slide to carry on');
  await touch('touchStart', [200, 500, 1]);
  await move(150);
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => game.sim.t > 9), 'steering carries on');
  await touch('touchEnd');
  console.log('touch ok');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
