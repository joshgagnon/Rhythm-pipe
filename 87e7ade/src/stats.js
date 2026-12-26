// How playtests are going: crashes, frame rate, and how far people get.
// Each report is the whole visit so far, so the newest one for a visit replaces the rest.
// Reports go only to the collector set by tools/playtest.js. Without one, nothing is sent.

const id = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => n.toString(16).padStart(2, '0')).join('');
const MOST_LEVELS = 15, BEAT = 5000;

export class Stats {
  constructor(store, version, collector) {
    [this.url, this.field] = (collector || '').split(' ');
    this.on = Boolean(this.url && this.field);
    this.store = store;
    this.all = { frames: 0, time: 0, slow: 0, stalls: 0, worst: 0 };
    this.level = null;
    this.sent = '';
    this.visit = { v: 1, id: id(), player: '', build: version, began: new Date().toISOString(), secs: 0, end: 'open', runs: 0, lost: 0, errors: [], device: {}, levels: [] };
    window.addEventListener('error', (e) => this.error(e.error || e.message, `${e.filename || ''}:${e.lineno || ''}`));
    window.addEventListener('unhandledrejection', (e) => this.error(e.reason));
    if (!this.on) return;

    this.visit.player = store.get('player', '') || id(); // a random number, to tell visits by one player apart
    store.set('player', this.visit.player);
    // Closing or leaving the page clears this. If it is still here, the last visit was cut off.
    const cut = store.get('alive', null);
    if (cut) this.post({ ...cut, end: 'cut off' });
    this.beat();
    setInterval(() => { if (!document.hidden) this.beat(); }, BEAT);
    const leave = () => { this.send('left'); store.set('alive', null); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else this.beat(); });
    window.addEventListener('pagehide', leave);
  }

  /** What it is running on. */
  describe(renderer) {
    const ua = navigator.userAgent, d = this.visit.device;
    const os = /(iPhone|iPad).*? OS ([\d_]+)|(Android) ([\d.]+)|(Windows|Macintosh|Linux)/.exec(ua) || [];
    const browser = /(EdgA?|OPR|SamsungBrowser|FxiOS|Firefox|CriOS|Chrome)\/(\d+)/.exec(ua) || /(Version)\/([\d.]+).*Safari/.exec(ua) || [];
    d.os = [os[1] || os[3] || os[5] || 'Unknown', (os[2] || os[4] || '').replace(/_/g, '.')].join(' ').trim();
    d.browser = `${(browser[1] || 'Unknown').replace('Version', 'Safari').replace('CriOS', 'Chrome').replace('FxiOS', 'Firefox')} ${browser[2] || ''}`.trim();
    d.screen = `${innerWidth}x${innerHeight}@${devicePixelRatio}`;
    navigator.userAgentData?.getHighEntropyValues?.(['model']).then(({ model }) => { if (model) d.model = model; }, () => {});
    if (!renderer) return;
    this.renderer = renderer;
    const { gl } = renderer, info = gl.getExtension('WEBGL_debug_renderer_info');
    d.gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 80);
    gl.canvas.addEventListener('webglcontextlost', () => { this.visit.lost++; this.soon(); });
  }

  error(reason, at = '') {
    const { errors } = this.visit, message = String(reason?.message || reason || 'Unknown error');
    const where = /([\w-]+\.js:\d+)/.exec(reason?.stack || '')?.[1] || at.split('/').pop();
    const text = `${message} (${where})`.slice(0, 200), seen = errors.find((e) => e.text === text);
    if (seen) seen.times++;
    else if (errors.length < 8) { errors.push({ text, times: 1 }); this.soon(); }
  }

  /** A level starts. */
  begin(sim, runs) {
    this.visit.runs = runs;
    this.from = { score: sim.score, landed: sim.landed, bails: sim.bails, timed: sim.timed, perfects: sim.perfects };
    this.level = { world: sim.world.id, n: sim.stage + 1, run: runs, done: false, secs: 0, far: 0, score: 0, landed: 0, bails: 0, timed: 0, perfects: 0, picks: [], frames: 0, slow: 0, stalls: 0, worst: 0 };
    this.visit.levels.push(this.level);
    if (this.visit.levels.length > MOST_LEVELS) this.visit.levels.shift();
  }

  /** One drawn frame of play, `dt` seconds after the last. */
  frame(dt, sim) {
    if (!(dt > 0) || dt > 5) return; // the phone was asleep
    for (const p of [this.all, this.level]) {
      p.frames++;
      if (p === this.all) p.time += dt; else p.secs += dt;
      if (dt > 0.03) p.slow++;
      if (dt > 0.1) p.stalls++;
      p.worst = Math.max(p.worst, Math.round(dt * 1000));
    }
    this.tally(sim);
  }

  tally(sim) {
    for (const key in this.from) this.level[key] = sim[key] - this.from[key];
    this.level.far = Math.min(100, Math.round((100 * sim.z) / sim.finish));
  }

  pick(chosen, offered) {
    this.level?.picks.push([chosen, ...offered.filter((other) => other !== chosen)].join('>'));
  }

  finish(sim) {
    this.tally(sim);
    this.level.done = true;
    this.level.far = 100;
    this.send('open');
  }

  get fps() { return this.all.time ? Math.round(this.all.frames / this.all.time) : 0; }
  get slow() { return this.all.frames ? Math.round((100 * this.all.slow) / this.all.frames) : 0; }

  report(end) {
    const { visit, all } = this;
    visit.end = end;
    visit.secs = Math.round(performance.now() / 1000);
    Object.assign(visit, { fps: this.fps, slow: this.slow, stalls: all.stalls, worst: all.worst });
    if (this.renderer) visit.device.ratio = Math.min(devicePixelRatio || 1, this.renderer.maxRatio);
    return { ...visit, levels: visit.levels.map((l) => ({ ...l, secs: Math.round(l.secs) })) };
  }

  beat() { this.store.set('alive', this.report('open')); }

  /** Errors tend to come in bursts: wait for the rest. */
  soon() {
    if (!this.on || this.waiting) return;
    this.waiting = setTimeout(() => { this.waiting = 0; this.send('open'); }, 2000);
  }

  send(end) {
    if (!this.on) return;
    const report = this.report(end), same = JSON.stringify({ ...report, secs: 0 });
    if (same === this.sent) return;
    this.sent = same;
    this.post(report);
  }

  /** Reports that could not be sent wait for the next one that can. */
  async post(report) {
    const waiting = [...this.store.get('unsent', []).filter((r) => r.id !== report.id), report].slice(-5);
    this.store.set('unsent', waiting);
    for (const each of waiting) {
      try {
        await fetch(this.url, { method: 'POST', mode: 'no-cors', keepalive: true, body: new URLSearchParams({ [this.field]: JSON.stringify(each) }) });
      } catch { return; }
      const text = JSON.stringify(each);
      this.store.set('unsent', this.store.get('unsent', []).filter((r) => JSON.stringify(r) !== text));
    }
  }
}
