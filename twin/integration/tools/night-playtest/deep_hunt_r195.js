#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R195 (F815-F818):
 *  - F815: twin/integration/world/adapters/52-procgen.js (synced x2) — throwing YZW.register guard, throwing world.player/providers isolated in update()/dispose(), frozen el / throwing world.player isolated in hudPanels.render()
 *  - F816: twin/integration/world/adapters/61-beauty.js (synced x2) — throwing YZW.register guard, mid-build GPU throw disposes mat/glow/dome (0 leaks), throwing world getters isolated in update()/dispose()
 *  - F817: twin/integration/world/adapters/66-wanted.js (synced x2) — throwing YZW.register guard, throwing world.player/YZTraffic isolated in update(), frozen el isolated in hudPanels.render()/show()
 *  - F818: twin/integration/world/adapters/70-present.js (synced x2) — throwing YZW.register guard, throwing world.coords isolated in init()/dispose(), throwing world.player isolated in modes[0].update()
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const MODE = process.argv.includes('--after') ? 'after' : 'before';
const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD_DIR = path.join(TWIN, 'integration/world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

async function runTests() {
  const s52 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/52-procgen.js'), 'utf8');
  const s52P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/52-procgen.js'), 'utf8');
  const s61 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/61-beauty.js'), 'utf8');
  const s61P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/61-beauty.js'), 'utf8');
  const s66 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/66-wanted.js'), 'utf8');
  const s66P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/66-wanted.js'), 'utf8');
  const s70 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/70-present.js'), 'utf8');
  const s70P = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/70-present.js'), 'utf8');

  // --- F815: 52-procgen.js ---
  try {
    new Function('YZW', s52)({ register() { throw new Error('boom:reg52'); } });
    record('F815a_procgen52_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F815a_procgen52_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', s52)({ register(d) { def = d; } });
    def.update(0.016, { get player() { throw new Error('boom:pl52'); } });
    def.dispose({ get providers() { throw new Error('boom:pr52'); } });
    record('F815b_procgen52_update_dispose_throwing_world', true, 'survived throwing player/providers');
  } catch (e) {
    record('F815b_procgen52_update_dispose_throwing_world', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s52.replace('const G = {', 'const G = globalThis.__G52 = {');
    new Function('YZW', inst)({ register(d) { def = d; } });
    globalThis.__G52.pole = { count: 12 };
    globalThis.__G52.cw = { count: 4 };
    def.hudPanels[0].render(Object.freeze({ textContent: '' }), { player: { mode: 'dev' } });
    delete globalThis.__G52;
    record('F815c_procgen52_hudpanel_frozen_el_and_synced', s52 === s52P, `synced=${s52 === s52P}`);
  } catch (e) {
    delete globalThis.__G52;
    record('F815c_procgen52_hudpanel_frozen_el_and_synced', false, 'threw: ' + e.message);
  }

  // --- F816: 61-beauty.js ---
  try {
    new Function('YZW', 'window', s61)({ register() { throw new Error('boom:reg61'); } }, {});
    record('F816a_beauty61_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F816a_beauty61_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [], disposed = [];
    const mk = (tag) => { const o = { tag, dispose() { disposed.push(tag); } }; created.push(o); return o; };
    const THREE = {
      SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, BackSide: 1, AdditiveBlending: 2,
      ShaderMaterial: function () { const o = mk('mat'); o.uniforms = { uTime: { value: 0 }, uClear: { value: 0 }, uCover: { value: 0 }, uNight: { value: 0 }, uGolden: { value: 0 }, uSun: { value: { set() {} } }, uMoon: { value: { set() {} } }, uMoonOn: { value: { setScalar() {} } }, uWind: { value: { set() {} } } }; return o; },
      CanvasTexture: function () { return mk('tex'); },
      SpriteMaterial: function (opts) { const o = mk('smat'); o.map = opts && opts.map; return o; },
      Sprite: function (m) { return { material: m, scale: { set() {} } }; },
      SphereGeometry: function () { throw new Error('boom:sphere61'); },
      Mesh: function (g, m) { return { geometry: g, material: m }; },
      Vector3: function () { return { set() {}, setScalar() {} }; },
      Vector2: function () { return { set() {} }; },
      Color: function () { return { lerp() {}, clone() { return this; } }; },
    };
    const doc = { createElement() { return { width: 0, height: 0, getContext() { return { createRadialGradient() { return { addColorStop() {} }; }, fillRect() {} }; } }; } };
    new Function('YZW', 'window', 'THREE', 'document', s61)({ register(d) { def = d; } }, {}, THREE, doc);
    try {
      def.init({ renderer: {}, scene: {}, sun: { elevation: 30 }, weather: { cloud: 0 } }, { group: () => ({ add() {} }), on() {} });
    } catch (_) {}
    const leaked = created.length - disposed.length;
    record('F816b_beauty61_midbuild_throw_no_gpu_leak', created.length >= 3 && leaked === 0, `created=${created.length} disposed=${disposed.length} leaked=${leaked}`);
  } catch (e) {
    record('F816b_beauty61_midbuild_throw_no_gpu_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const inst = s61.replace('const Z = {', 'const Z = globalThis.__Z61 = {');
    new Function('YZW', 'window', inst)({ register(d) { def = d; } }, {});
    globalThis.__Z61.dome = { visible: true, position: { copy() {} } };
    globalThis.__Z61.mat = { uniforms: { uTime: { value: 0 } } };
    def.update(0.016, { get camera() { throw new Error('boom:cam61'); } });
    def.dispose({ get renderer() { throw new Error('boom:ren61'); } });
    delete globalThis.__Z61;
    record('F816c_beauty61_update_dispose_throwing_world_and_synced', s61 === s61P, `synced=${s61 === s61P}`);
  } catch (e) {
    delete globalThis.__Z61;
    record('F816c_beauty61_update_dispose_throwing_world_and_synced', false, 'threw: ' + e.message);
  }

  // --- F817: 66-wanted.js ---
  try {
    const yzw = { register() { throw new Error('boom:reg66'); } };
    new Function('window', 'YZW', 'location', 'module', s66)({ YZW: yzw }, yzw, { search: '' }, undefined);
    record('F817a_wanted66_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F817a_wanted66_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const yzw = { register(d) { def = d; } };
    const win = { YZW: yzw, get YZTraffic() { throw new Error('boom:tr66'); } };
    new Function('window', 'YZW', 'location', 'module', s66)(win, yzw, { search: '' }, undefined);
    def.update(0.016, { get player() { throw new Error('boom:pl66'); } });
    def.update(0.016, { player: { mode: 'car' } });
    record('F817b_wanted66_update_throwing_world_traffic', true, 'survived throwing player/YZTraffic');
  } catch (e) {
    record('F817b_wanted66_update_throwing_world_traffic', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const yzw = { register(d) { def = d; } };
    const win = { YZW: yzw };
    new Function('window', 'YZW', 'location', 'module', s66)(win, yzw, { search: '' }, undefined);
    win.YZWanted.active = true;
    win.YZWanted.el = Object.freeze({ hidden: true, textContent: '', setAttribute() { throw new Error('boom:attr66'); } });
    win.YZWanted.add(120, 'test');
    def.hudPanels[0].render(Object.freeze({ innerHTML: '' }));
    record('F817c_wanted66_frozen_el_and_synced', s66 === s66P, `synced=${s66 === s66P}`);
  } catch (e) {
    record('F817c_wanted66_frozen_el_and_synced', false, 'threw: ' + e.message);
  }

  // --- F818: 70-present.js ---
  try {
    new Function('YZW', 'window', s70)({ register() { throw new Error('boom:reg70'); } }, {});
    record('F818a_present70_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F818a_present70_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { PGEO: { itmToWgs84() {}, wgs84ToItm() {} } };
    new Function('YZW', 'window', s70)({ register(d) { def = d; } }, win);
    def.init({ get coords() { throw new Error('boom:c70i'); } });
    def.init({ coords: {} });
    def.dispose({ get coords() { throw new Error('boom:c70d'); } });
    record('F818b_present70_init_dispose_throwing_coords', true, 'survived throwing coords in init/dispose');
  } catch (e) {
    record('F818b_present70_init_dispose_throwing_coords', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', 'window', s70)({ register(d) { def = d; } }, {});
    const res = def.modes[0].update(0.016, { get player() { throw new Error('boom:pl70'); } });
    record('F818c_present70_mode_update_throwing_player_and_synced', res && res.x === 0 && s70 === s70P, `ok=${!!res} synced=${s70 === s70P}`);
  } catch (e) {
    record('F818c_present70_mode_update_throwing_player_and_synced', false, 'threw: ' + e.message);
  }
}

async function runLiveCheck() {
  if (MODE !== 'after') return;
  const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');
  const srv = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD_DIR, clean === '/' ? 'index.html' : clean);
    if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(fp).toLowerCase();
    const ct = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gz': 'application/octet-stream' }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const faults = [];
    page.on('pageerror', e => faults.push('pageerror:' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') {
        const t = m.text();
        if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) faults.push('console:' + t);
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(SHOTS, 'dh195_world_after.jpg'), type: 'jpeg', quality: 75 });
    record('LIVE_world_clean', faults.length === 0, JSON.stringify({ faults: faults.length, list: faults.slice(0, 3) }));
  } finally {
    await browser.close();
    srv.close();
  }
}

(async () => {
  await runTests();
  await runLiveCheck();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== DEEP HUNT R195 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R195_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
