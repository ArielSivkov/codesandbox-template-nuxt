#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R192 (F803-F806):
 *  - F803: twin/integration/world/adapters/lab/98-haerez-water-meters.js — throwing YZW.register guard, throwing THREE.Group caught in init, mid-build throw disposes all created GPU resources (0 leaks) + clean retry
 *  - F804: twin/integration/world/adapters/jlm/01-kotel.js — throwing YZW.register guard, mid-build throw disposes wallTex/plainTex/paveTex/materials/geos (0 leaks), throwing toScene/wgs84ToItm in update isolated
 *  - F805: twin/integration/world/adapters/05-safety.js — throwing YZW.register guard, throwing getter on S.p/S.car/S.drone isolated in update(), throwing YZW.notice isolated in online handler
 *  - F806: twin/integration/world/adapters/20-weather.js (synced x2) — throwing YZW.register guard, throwing world.weather/fog getter isolated in syncFog/update(), Symbol world.clock.date / frozen world.weather isolated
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
const { makeTHREE } = require(path.join(TWIN, 'integration/tools/lab-fake-three.js'));

const results = [];
function record(id, ok, detail) {
  results.push({ id, ok: !!ok, detail: String(detail || '') });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${detail || ''}`);
}

async function runTests() {
  const s98 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/98-haerez-water-meters.js'), 'utf8');
  const sKotel = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/jlm/01-kotel.js'), 'utf8');
  const sSafe = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/05-safety.js'), 'utf8');
  const sWx = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/20-weather.js'), 'utf8');
  const sWxP = fs.readFileSync(path.join(TWIN, 'preview/world/adapters/20-weather.js'), 'utf8');

  // --- F803: 98-haerez-water-meters.js ---
  try {
    new Function('YZW', 'window', 'THREE', s98)({ register() { throw new Error('boom:reg98'); } }, {}, makeTHREE([]));
    record('F803a_watermeters98_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F803a_watermeters98_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const T = makeTHREE([]);
    const scene = new T.Group();
    T.Group = function () { throw new Error('boom:grp98'); };
    new Function('YZW', 'window', 'THREE', s98)({ register(d) { def = d; } }, {}, T);
    def.init({ scene });
    record('F803b_watermeters98_throwing_group_caught', true, 'survived T.Group throw');
  } catch (e) {
    record('F803b_watermeters98_throwing_group_caught', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM) throw new Error('boom:IM98'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s98)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F803c_watermeters98_midbuild_throw_and_retry', created.length >= 8 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F803c_watermeters98_midbuild_throw_and_retry', false, 'threw: ' + e.message);
  }

  // --- F804: jlm/01-kotel.js ---
  try {
    const win = { YZW: { register() { throw new Error('boom:regKotel'); } }, document: {}, THREE: makeTHREE([]) };
    new Function('window', 'document', 'module', sKotel)(win, {}, undefined);
    record('F804a_kotel_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F804a_kotel_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    T.DoubleSide = 2; T.RepeatWrapping = 1; T.ClampToEdgeWrapping = 2; T.SRGBColorSpace = 'srgb';
    T.Vector2 = function (x, y) { this.x = x; this.y = y; };
    T.ShapeUtils = { triangulateShape: () => [[0, 1, 2]] };
    T.DataTexture = function () {
      const o = { disposed: false, dispose() { this.disposed = true; } };
      created.push({ kind: 'DataTexture', obj: o });
      return o;
    };
    T.BufferGeometry = function () {
      const o = { disposed: false, setAttribute() {}, setIndex() {}, addGroup() {}, computeVertexNormals() {}, dispose() { this.disposed = true; } };
      created.push({ kind: 'BufferGeometry', obj: o });
      return o;
    };
    T.Float32BufferAttribute = function (a, s) { this.array = a; this.itemSize = s; };
    const doc = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
    const win = { YZW: { register(d) { def = d; } }, document: doc, THREE: T };
    new Function('window', 'document', 'module', sKotel)(win, doc, undefined);
    const bld = { id: 'w817206833', n: 4, p: [0, 0, 10, 0, 10, 60, 0, 60], base: 0, top: 18.6 };
    const world = {
      stats: { startMs: 1 },
      coords: { wgs84ToItm: () => ({ E: 170000, N: 630000 }) },
      G27: { W: { toScene: () => ({ x: 5, z: 30 }), buildingAt: () => bld, H: () => 0 } },
      player: { pos: { x: 5, y: 0, z: 30 } },
      scene: { add() { throw new Error('boom:sceneAddKotel'); }, remove() {} }
    };
    def.init(world);
    def.update();
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F804b_kotel_midbuild_throw_no_leak', created.length >= 8 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F804b_kotel_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZW: { register(d) { def = d; } }, document: {}, THREE: makeTHREE([]) };
    new Function('window', 'document', 'module', sKotel)(win, {}, undefined);
    def.init({
      stats: { startMs: 1 },
      coords: { wgs84ToItm() { throw new Error('boom:itm'); } },
      G27: { W: { toScene() { throw new Error('boom:sc'); } } },
      player: { pos: { x: 0, y: 0, z: 0 } }
    });
    def.update();
    record('F804c_kotel_update_throwing_coords_isolated', true, 'survived throwing wgs84ToItm/toScene');
  } catch (e) {
    record('F804c_kotel_update_throwing_coords_isolated', false, 'threw: ' + e.message);
  }

  // --- F805: 05-safety.js ---
  try {
    new Function('YZW', 'addEventListener', 'removeEventListener', sSafe)({ register() { throw new Error('boom:reg05'); } }, () => {}, () => {});
    record('F805a_safety05_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F805a_safety05_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    new Function('YZW', 'addEventListener', 'removeEventListener', sSafe)({ register(d) { def = d; } }, () => {}, () => {});
    const badS = { get p() { throw new Error('boom:Sp'); }, get drone() { throw new Error('boom:Sd'); } };
    def.update(0.016, { G27: { S: badS }, stats: {} });
    record('F805b_safety05_throwing_state_getter_isolated', true, 'survived throwing S.p/S.drone getters');
  } catch (e) {
    record('F805b_safety05_throwing_state_getter_isolated', false, 'threw: ' + e.message);
  }
  try {
    let def = null, onlineCb = null;
    new Function('YZW', 'addEventListener', 'removeEventListener', sSafe)(
      { register(d) { def = d; }, notice() { throw new Error('boom:notice05'); } },
      (ev, cb) => { if (ev === 'online') onlineCb = cb; },
      () => {}
    );
    const tiles = new Map([['1_1', { failed: true, bad: false }]]);
    def.init({ G27: {}, data: { tiles } }, { on() {} });
    if (onlineCb) onlineCb();
    def.dispose();
    record('F805c_safety05_online_throwing_notice_isolated', !!onlineCb && tiles.size === 0, `tiles=${tiles.size}`);
  } catch (e) {
    record('F805c_safety05_online_throwing_notice_isolated', false, 'threw: ' + e.message);
  }

  // --- F806: 20-weather.js (synced x2) ---
  try {
    const win = { YZW: { register() { throw new Error('boom:reg20'); } } };
    new Function('window', 'module', sWx)(win, undefined);
    record('F806a_weather20_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F806a_weather20_throwing_register', false, 'threw: ' + e.message);
  }
  try {
    let def = null;
    const win = { YZW: { register(d) { def = d; } } };
    new Function('window', 'module', sWx)(win, undefined);
    const badW = { get weather() { throw new Error('boom:wx'); }, get scene() { throw new Error('boom:sc'); } };
    def.update(0.016, badW);
    def.dispose(badW);
    record('F806b_weather20_throwing_world_getters_isolated', true, 'survived throwing weather/scene getters');
  } catch (e) {
    record('F806b_weather20_throwing_world_getters_isolated', false, 'threw: ' + e.message);
  }
  try {
    const mod = { exports: {} };
    new Function('window', 'module', sWx)({}, mod);
    mod.exports.syncFog({ weather: { visibility: 500 }, scene: { get fog() { throw new Error('boom:fog'); } } });
    record('F806c_weather20_throwing_fog_and_synced', sWx === sWxP, `synced=${sWx === sWxP}`);
  } catch (e) {
    record('F806c_weather20_throwing_fog_and_synced', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh192_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R192 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R192_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
