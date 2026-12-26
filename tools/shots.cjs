// Plays the game in a phone-sized browser and saves screenshots:
//   npm start &  node tools/shots.cjs [folder]
const { chromium, devices } = require('playwright');
const dir = process.argv[2] || 'export';
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Software rendering is far too slow to play in time with, so while playing
  // the game is drawn only for its picture, held still.
  const shot = async (name) => {
    await page.evaluate(() => new Promise((r) => { window.still?.(true); requestAnimationFrame(() => requestAnimationFrame(r)); }));
    await page.screenshot({ path: `${dir}/${name}.png` });
    await page.evaluate(() => window.still?.(false));
  };
  await page.goto(process.env.GAME || 'http://localhost:8080/?debug');
  await page.waitForTimeout(500);
  await shot('1-title');
  if (await page.locator('#play').isHidden()) throw new Error(`Renderer failed: ${await page.evaluate(() => import('./src/renderer.js').then((m) => { new m.Renderer(document.createElement('canvas')); }).catch((e) => e.message))}`);
  await page.tap('#play');
  await page.evaluate(() => { game.sim.finish = 340; game.sim.refresh(); });
  await page.waitForTimeout(300);
  await shot('1b-ready');
  await page.evaluate(() => {
    const { sim, view, renderer } = game, draw = renderer.draw.bind(renderer), step = sim.step.bind(sim), update = view.update.bind(view);
    renderer.pace = () => {}; // full resolution, however slow
    window.still = (on) => {
      window.frozen = on;
      renderer.draw = on ? draw : () => {};
      sim.step = on ? () => {} : step;
      view.update = on ? () => {} : update;
    };
    still(false);
  });
  // Real key events, timed by the same prediction the meter uses.
  await page.evaluate(() => {
    let held = 0;
    const key = (d, type) => d && window.dispatchEvent(new KeyboardEvent(type, { code: d < 0 ? 'ArrowLeft' : 'ArrowRight' }));
    const steer = (d) => { if (d !== held) { key(held, 'keyup'); key(d, 'keydown'); held = d; } };
    steer(1);
    window.bot = setInterval(() => {
      const { sim } = window.game;
      if (window.frozen) return;
      if (sim.mode === 'done') { held = 0; return; }
      if (!sim.z) { held = 0; return steer(1); }
      if (sim.choices) { // pick the first card, then steer again
        if (window.hold || document.getElementById('cards').inert) return;
        document.querySelector('#cards button').click();
        held = 0;
        return steer(-sim.side);
      }
      if (sim.mode === 'air') return steer(sim.airTime - sim.airT > 0.42 ? -sim.side : 0);
      const n = sim.predict();
      if (n && n.t - sim.c.lead < 0.01) steer(n.lip ? 0 : -Math.sign(sim.v));
      else if (!n && sim.t - sim.apexT < 0.5) steer(sim.apexDir);
    }, 4);
  });
  const until = (f) => page.waitForFunction(f, null, { timeout: 60000, polling: 'raf' });
  await page.waitForTimeout(700);
  await shot('2-start');
  await until(() => game.sim.mode === 'ride' && game.view.cue?.jump && game.view.cue.t < 0.3);
  await shot('3-wall');
  await until(() => game.sim.mode === 'air' && game.sim.landed > 2 && game.sim.airT > 0.8);
  await page.evaluate(() => { window.landedAt = game.sim.landed; });
  await shot('4-air');
  await until(() => game.sim.landed > window.landedAt && game.sim.t - game.view.reaction.t > 0.45);
  await shot('4b-cheer');
  await until(() => game.sim.mode === 'done');
  await page.waitForTimeout(300);
  await shot('5-results');
  await page.tap('#next');
  await until(() => game.sim.mode === 'air' && game.sim.stage === 1 && game.sim.airT > 0.4);
  await shot('5b-next-level');
  await page.evaluate(() => { game.show('pause'); document.getElementById('tune').open = true; });
  await shot('6-tune');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => { clearInterval(window.bot); game.demo(); });
  await page.waitForTimeout(400);
  await page.tap('#play');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(600);
  await page.evaluate(() => { game.sim.v = 19; });
  await page.keyboard.up('ArrowRight');
  await until(() => game.sim.mode === 'air' && game.sim.airT > 0.4);
  await shot('7-landscape');
  console.log('score', await page.evaluate(() => game.sim.score), 'errors', errors);
  await browser.close();
})();
