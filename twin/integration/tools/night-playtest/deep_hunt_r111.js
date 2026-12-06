/* deep_hunt_r111.js — סבב 111 (F479-F482)
 * מטרות:
 *   F479: twin/npc/js/npc.js (×3) — headless guard, Symbol-safe preLink/esc/fmt, NPC.create/makeUI null guards + post-dispose no-op
 *   F480: twin/weather/weather.js (sync-copies) — freeze constants/presets, Symbol-safe unit/wind/cacheKey conversions, fetchJson null-rejection & memoryStorage Symbol guards
 *   F481: twin/procgen/js/procgen.js (+ integration/preview preserving HALF_W) — strict UMD + freeze KINDS/FENCE_KINDS/BASIS, Symbol-safe fnv1a/mulberry32/decode/styleProbs, null-entry guards in occupancy/observed_points/observed_signs
 *   F482: twin/sky/src/sky.js (+ dist build & sync-copies) — freeze PLANETS/PLANET_HE, Symbol/NaN guards in nutation/meanObliquity/itmConvergenceDeg/twinVector/galacticToEquatorialJ2000/starApparent/milkyWay, riseSet Symbol h0/dip guard
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD_DIR = path.join(ROOT, 'integration/world');
const SHOTS_DIR = path.join(__dirname, 'shots');
const OUT_JSON = path.join(__dirname, 'DEEP_HUNT_R111_RESULTS.json');
const MODE = process.argv.includes('--before') ? 'before' : 'after';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const results = { round: 111, mode: MODE, ts: new Date().toISOString(), checks: [], findings: [], errors: [] };
function check(id, pass, detail) {
  results.checks.push({ id, pass: !!pass, detail: String(detail || '') });
  if (!pass) results.findings.push({ id, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + id + '  ' + (detail || ''));
}

function loadScriptStrict(relPath, extra) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const keys = Object.keys(extra || {});
  const vals = keys.map(k => extra[k]);
  const fn = new Function(...keys, '"use strict";\n' + code);
  fn.apply(undefined, vals);
}

async function run() {
  // === F479: twin/npc/js/npc.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('npc/js/npc.js', { window: undefined, document: undefined, self: undefined, navigator: undefined });
      aOk = true; aDet = 'headless load ok';
    } catch (e) { aDet = 'headless threw: ' + e.message; }
    check('F479a_npc_headless_load', aOk, aDet);

    let bOk = false, bDet = '';
    try {
      const win = { THREE: { Vector3: function () { this.set = () => this; this.project = () => this; } }, NPCLife: {}, NPCDialogue: {} };
      loadScriptStrict('npc/js/npc.js', { window: win, document: undefined, self: win, navigator: undefined });
      const u = win.NPC.preLink(null, { per: 40, h: 10, area: 100, floors: 3, src: Symbol('s'), id: Symbol('i') }, Symbol('w'));
      bOk = typeof u === 'string' && u.startsWith('https://yazam.esh27.com/#pre=');
      bDet = bOk ? 'Symbol-safe preLink ok' : 'unexpected preLink: ' + String(u).slice(0, 40);
    } catch (e) { bDet = 'preLink Symbol threw: ' + e.message; }
    check('F479b_npc_prelink_symbol', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const win = { THREE: { Vector3: function () { this.set = () => this; this.project = () => this; } }, NPCLife: {}, NPCDialogue: {} };
      loadScriptStrict('npc/js/npc.js', { window: win, document: undefined, self: win, navigator: undefined });
      const ui = win.NPC.makeUI({}, {});
      const r = await win.NPC.create(null);
      cOk = ui === null && r === null;
      cDet = cOk ? 'makeUI headless & create(null) return null' : 'ui=' + ui + ' r=' + r;
    } catch (e) { cDet = 'makeUI/create threw: ' + e.message; }
    check('F479c_npc_null_headless_api', cOk, cDet);
  }

  // === F480: twin/weather/weather.js ===
  {
    const wx = await import(pathToFileURL(path.join(ROOT, 'weather/weather.js')).href + '?r111=' + Date.now());
    const aOk = Object.isFrozen(wx.ATTRIBUTION) && Object.isFrozen(wx.ENDPOINTS) && Object.isFrozen(wx.VARS)
      && Object.isFrozen(wx.ARCHIVE_VARS) && Object.isFrozen(wx.PRESETS) && Object.isFrozen(wx.PRESETS['calm-clear']);
    check('F480a_weather_frozen_constants', aOk, aOk ? 'constants & presets frozen' : 'mutable constants/presets');

    let bOk = false, bDet = '';
    try {
      const s1 = wx.speedToMs(Symbol('v'));
      const t1 = wx.tempToC(Symbol('v'), Symbol('u'));
      const l1 = wx.lengthToMm(Symbol('v'), Symbol('u'));
      const d1 = wx.distToM(Symbol('v'), Symbol('u'));
      const p1 = wx.pressureToHpa(Symbol('v'), Symbol('u'));
      const wv = wx.windToVector(Symbol('s'), Symbol('d'));
      const vw = wx.vectorToWind({ x: Symbol('x'), z: Symbol('z') });
      const ck = wx.cacheKey(Symbol('k'), 31.8, 34.65, Symbol('e'));
      bOk = s1 === null && t1 === null && l1 === null && d1 === null && p1 === null
        && wv && wv.x === 0 && wv.z === 0 && vw && vw.speed_ms === 0 && typeof ck === 'string';
      bDet = bOk ? 'Symbol-safe weather conversions ok' : 'unexpected return';
    } catch (e) { bDet = 'weather Symbol threw: ' + e.message; }
    check('F480b_weather_symbol_safe', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const st = wx.memoryStorage();
      st.setItem('k', Symbol('v'));
      const res = await wx.getWeather({ lat: 31.8, lon: 34.65, storage: st, fetchImpl: () => Promise.reject(null) });
      cOk = res && res.status === 'preset' && res.error && res.error.code === 'NETWORK';
      cDet = cOk ? 'null rejection + Symbol setItem safe' : 'unexpected res: ' + JSON.stringify(res && res.error);
    } catch (e) { cDet = 'fetchJson/memoryStorage threw: ' + e.message; }
    check('F480c_weather_null_reject_memstorage', cOk, cDet);
  }

  // === F481: twin/procgen/js/procgen.js ===
  {
    let aOk = false, aDet = '';
    try {
      loadScriptStrict('procgen/js/procgen.js', { module: undefined, self: undefined, window: undefined });
      const PG = require(path.join(ROOT, 'procgen/js/procgen.js'));
      aOk = Object.isFrozen(PG.KINDS) && Object.isFrozen(PG.FENCE_KINDS) && Object.isFrozen(PG.BASIS);
      aDet = aOk ? 'strict UMD + frozen KINDS/FENCE_KINDS/BASIS ok' : 'unfrozen procgen exports';
    } catch (e) { aDet = 'strict UMD threw: ' + e.message; }
    check('F481a_procgen_umd_frozen', aOk, aDet);

    const PG = require(path.join(ROOT, 'procgen/js/procgen.js'));
    let bOk = false, bDet = '';
    try {
      const h = PG.fnv1a(Symbol('s'));
      const r = PG.mulberry32(Symbol('a'))();
      const tile = { k: 't1', o: [0, 0], b: [], rd: [{ n: Symbol('n'), c: Symbol('c'), r: [Symbol('x'), 10, 200, 0] }] };
      const rules = { p_style_given_road_class: { v: { '2': { s1: 1 } } }, params: { s1: {} } };
      const out = PG.generateTile(tile, rules);
      bOk = Number.isFinite(h) && Number.isFinite(r) && out && typeof out.total === 'number';
      bDet = bOk ? 'Symbol-safe fnv1a/mulberry32/generateTile ok' : 'unexpected out';
    } catch (e) { bDet = 'procgen Symbol threw: ' + e.message; }
    check('F481b_procgen_symbol_safe', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const tile = { k: 't2', o: [0, 0], b: [null], rd: [{ n: 'רחוב', c: 2, r: [0, 0, 500, 0] }, { n: 'חוצה', c: 2, r: [0, -200, 0, 400] }] };
      const rules = {
        p_style_given_road_class: { v: { '2': { s1: 1 } } },
        params: { s1: {} },
        observed_points: [null, { x: 10, y: 10, cls: 's1' }],
        observed_signs: [null, { x: 10, y: 10, style: 'old_white' }]
      };
      const out = PG.generateTile(tile, rules);
      cOk = out && typeof out.total === 'number' && out.roads.length === 2;
      cDet = cOk ? 'null entries in tile.b/observed_points/observed_signs safe' : 'unexpected out';
    } catch (e) { cDet = 'procgen null entries threw: ' + e.message; }
    check('F481c_procgen_null_entries', cOk, cDet);
  }

  // === F482: twin/sky/src/sky.js ===
  {
    const SKY = await import(pathToFileURL(path.join(ROOT, 'sky/src/sky.js')).href + '?r111=' + Date.now());
    const aOk = Object.isFrozen(SKY.PLANETS) && Object.isFrozen(SKY.PLANET_HE);
    check('F482a_sky_frozen_constants', aOk, aOk ? 'PLANETS & PLANET_HE frozen' : 'mutable PLANETS/PLANET_HE');

    let bOk = false, bDet = '';
    try {
      const nu = SKY.nutation(Symbol('T'));
      const ob = SKY.meanObliquity(Symbol('T'));
      const ic = SKY.itmConvergenceDeg(Symbol('la'), 34.65);
      const tv = SKY.twinVector(Symbol('a'), 180, Symbol('g'));
      const gq = SKY.galacticToEquatorialJ2000(Symbol('l'), Symbol('b'));
      const sa = SKY.starApparent(Symbol('r'), 0, Symbol('p'), 0, Date.now());
      const mw = SKY.milkyWay(Date.now(), 5, Symbol('s'));
      bOk = Number.isFinite(nu.dpsi) && Number.isFinite(ob) && Number.isFinite(ic)
        && Number.isFinite(tv.x) && Number.isFinite(tv.y) && Number.isFinite(tv.z)
        && gq.every(Number.isFinite) && Number.isFinite(sa.ra) && Number.isFinite(sa.dec)
        && Array.isArray(mw) && mw.length === 5;
      bDet = bOk ? 'Symbol-safe sky math ok' : 'non-finite sky output';
    } catch (e) { bDet = 'sky Symbol threw: ' + e.message; }
    check('F482b_sky_symbol_safe', bOk, bDet);

    let cOk = false, cDet = '';
    try {
      const rs = SKY.riseSet('Sun', 2460000.0, 31.8, 34.65, { h0: Symbol('h'), dip: Symbol('d') });
      cOk = rs && Number.isFinite(rs.rise) && Number.isFinite(rs.set);
      cDet = cOk ? 'riseSet Symbol h0/dip safe' : 'riseSet failed: ' + JSON.stringify(rs);
    } catch (e) { cDet = 'riseSet Symbol threw: ' + e.message; }
    check('F482c_sky_riseset_symbol', cOk, cDet);
  }

  // === LIVE_world_clean (--after only) ===
  if (MODE === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.bin': 'application/octet-stream' };
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fp.startsWith(WORLD_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const errs = [];
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      page.on('console', m => {
        if (m.type() === 'error') {
          const t = m.text();
          if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push('console: ' + t);
        }
      });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')];
        const b = btns.find(x => (x.textContent || '').includes('הדמות'));
        if (b) b.click();
      });
      await page.waitForTimeout(3000);
      fs.mkdirSync(SHOTS_DIR, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS_DIR, 'dh111_world_after.jpg'), type: 'jpeg', quality: 82 });
      const liveOk = await page.evaluate(() => {
        const hasPG = !!(window.ESH_PROCGEN && Object.isFrozen(window.ESH_PROCGEN.KINDS));
        const hasSky = !!(window.ESH27Sky && Object.isFrozen(window.ESH27Sky.PLANETS));
        return { hasPG, hasSky, faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 };
      });
      check('LIVE_world_clean', errs.length === 0 && liveOk.faults === 0 && liveOk.hasPG && liveOk.hasSky, JSON.stringify({ errs, liveOk }));
    } finally {
      await browser.close();
      server.close();
    }
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2));
  const passed = results.checks.filter(c => c.pass).length;
  console.log(`\nSUMMARY R111 [${MODE}]: ${passed}/${results.checks.length} PASS, ${results.findings.length} findings`);
  process.exit(results.findings.length === 0 ? 0 : 1);
}

run().catch(e => { console.error(e); process.exit(2); });
