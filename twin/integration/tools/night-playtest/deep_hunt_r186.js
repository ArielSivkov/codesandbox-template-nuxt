#!/usr/bin/env node
'use strict';
/**
 * Deep Hunt R186 (F779-F782):
 *  - F779: twin/pipeline/yazam/shadow.py — height_from_shadow rejects negative/NaN shadow_len_m & sigma, sun_position validates finite lat/lon & clamps asin domain
 *  - F780: twin/recon/session_gate.py — gate() filters non-dict/NaN/bool coords, handles radius_m<=0/NaN without ZeroDivisionError, tolerates missing byte_size & NaN headings
 *  - F781: twin/integration/world/adapters/lab/80-home-playground.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), clean init() retry after throw
 *  - F782: twin/integration/world/adapters/lab/81-lido-railing.js — throwing YZW.register guard, mid-build throw disposes all created GPU resources (0 leaks), clean init() retry after throw
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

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

function runPy(code) {
  const out = execFileSync('py', ['-I', '-X', 'utf8', '-c', code], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out.trim());
}

async function runTests() {
  const shadowPath = path.join(TWIN, 'pipeline/yazam/shadow.py').replace(/\\/g, '/');
  const gatePath = path.join(TWIN, 'recon/session_gate.py').replace(/\\/g, '/');
  const s80 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/80-home-playground.js'), 'utf8');
  const s81 = fs.readFileSync(path.join(TWIN, 'integration/world/adapters/lab/81-lido-railing.js'), 'utf8');

  // --- F779: pipeline/yazam/shadow.py ---
  try {
    const r = runPy(`
import importlib.util, json, math
from datetime import datetime, timezone
spec = importlib.util.spec_from_file_location("shadow", "${shadowPath}")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
dt = datetime(2026, 6, 21, 9, 0, tzinfo=timezone.utc)
res = {}
# F779a: negative & NaN shadow_len_m must raise ValueError
ok_neg = ok_nan = False
try: m.height_from_shadow(-10.0, dt, 31.8, 34.65)
except ValueError: ok_neg = True
except Exception: pass
try: m.height_from_shadow(float("nan"), dt, 31.8, 34.65)
except ValueError: ok_nan = True
except Exception: pass
res["a"] = ok_neg and ok_nan
# F779b: NaN/out-of-range lat/lon must raise ValueError
ok_lat = ok_lon = False
try: m.sun_position(dt, float("nan"), 34.65)
except ValueError: ok_lat = True
except Exception: pass
try: m.sun_position(dt, 120.0, 34.65)
except ValueError: ok_lon = True
except Exception: pass
res["b"] = ok_lat and ok_lon
# F779c: negative/NaN sigma must raise ValueError AND valid call still works
ok_sig = False
try: m.height_from_shadow(10.0, dt, 31.8, 34.65, len_sigma_m=-1.0)
except ValueError: ok_sig = True
except Exception: pass
ok_val = False
try:
    h = m.height_from_shadow(10.0, dt, 31.8, 34.65)
    ok_val = math.isfinite(h["h"]) and h["h"] > 0 and math.isfinite(h["sigma"])
except Exception: pass
res["c"] = ok_sig and ok_val
print(json.dumps(res))
`);
    record('F779a_shadow_rejects_neg_and_nan_len', r.a, JSON.stringify(r));
    record('F779b_shadow_rejects_invalid_lat_lon', r.b, JSON.stringify(r));
    record('F779c_shadow_rejects_bad_sigma_and_keeps_valid', r.c, JSON.stringify(r));
  } catch (e) {
    record('F779a_shadow_rejects_neg_and_nan_len', false, 'py err: ' + e.message);
    record('F779b_shadow_rejects_invalid_lat_lon', false, 'py err: ' + e.message);
    record('F779c_shadow_rejects_bad_sigma_and_keeps_valid', false, 'py err: ' + e.message);
  }

  // --- F780: recon/session_gate.py ---
  try {
    const r = runPy(`
import importlib.util, json, math
spec = importlib.util.spec_from_file_location("sg", "${gatePath}")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
res = {}
# F780a: non-dict / NaN / bool coords filtered cleanly without crash
try:
    g = m.gate([None, "bad", {"lat": float("nan"), "lon": 34.65}, {"lat": True, "lon": 34.65}])
    res["a"] = (isinstance(g, dict) and g.get("ok") is False)
except Exception as e:
    res["a"] = False; res["a_err"] = str(e)
# F780b: radius_m <= 0 or NaN returns ok=False cleanly (no StatisticsError/ZeroDivisionError)
try:
    good = [{"lat": 31.8, "lon": 34.65, "heading_deg": 10, "mode": "walk", "byte_size": 500000}]
    g1 = m.gate(good, radius_m=-5.0)
    g2 = m.gate(good, radius_m=float("nan"))
    res["b"] = (g1.get("ok") is False and g2.get("ok") is False)
except Exception as e:
    res["b"] = False; res["b_err"] = str(e)
# F780c: missing byte_size & NaN heading_deg tolerated cleanly + self-test assertions still pass
try:
    g3 = m.gate([{"lat": 31.8, "lon": 34.65, "heading_deg": float("nan")}, {"lat": 31.80001, "lon": 34.65, "heading_deg": 45}])
    sp = m._span([350, 10])
    res["c"] = (isinstance(g3, dict) and g3.get("ok") is False and g3["measured"]["median_kb"] == 0 and sp == 20.0)
except Exception as e:
    res["c"] = False; res["c_err"] = str(e)
print(json.dumps(res))
`);
    record('F780a_session_gate_bad_frames_filtered', r.a, JSON.stringify(r));
    record('F780b_session_gate_bad_radius_no_crash', r.b, JSON.stringify(r));
    record('F780c_session_gate_missing_bytes_and_nan_heading', r.c, JSON.stringify(r));
  } catch (e) {
    record('F780a_session_gate_bad_frames_filtered', false, 'py err: ' + e.message);
    record('F780b_session_gate_bad_radius_no_crash', false, 'py err: ' + e.message);
    record('F780c_session_gate_missing_bytes_and_nan_heading', false, 'py err: ' + e.message);
  }

  // --- F781: 80-home-playground.js ---
  // F781a: throwing YZW.register caught cleanly
  try {
    new Function('YZW', 'window', 'THREE', s80)({ register() { throw new Error('boom:reg80'); } }, {}, makeTHREE([]));
    record('F781a_playground80_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F781a_playground80_throwing_register', false, 'threw: ' + e.message);
  }

  // F781b: mid-build throw (3rd BoxGeometry throws after green/yellow/ladderG/platG created, before g.add) disposes ALL created GPU resources
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 3) throw new Error('boom:box3'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s80)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F781b_playground80_midbuild_throw_no_leak', created.length >= 4 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F781b_playground80_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }

  // F781c: SphereGeometry throw before posts added to g disposes postG/postM/headM too (no orphaned GPU objects)
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    T.SphereGeometry = function () { throw new Error('boom:sphere80'); };
    new Function('YZW', 'window', 'THREE', s80)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F781c_playground80_orphan_geo_disposed', created.length > 0 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F781c_playground80_orphan_geo_disposed', false, 'threw: ' + e.message);
  }

  // --- F782: 81-lido-railing.js ---
  // F782a: throwing YZW.register caught cleanly
  try {
    new Function('YZW', 'window', 'THREE', s81)({ register() { throw new Error('boom:reg81'); } }, {}, makeTHREE([]));
    record('F782a_railing81_throwing_register', true, 'survived YZW.register throw');
  } catch (e) {
    record('F782a_railing81_throwing_register', false, 'threw: ' + e.message);
  }

  // F782b: mid-build throw (2nd BoxGeometry throws after mat + posts created, before inner.add) disposes ALL created GPU resources
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigBox = T.BoxGeometry;
    let boxN = 0;
    T.BoxGeometry = function (...a) { if (++boxN === 2) throw new Error('boom:box2'); return new OrigBox(...a); };
    new Function('YZW', 'window', 'THREE', s81)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked = created.filter(c => !c.obj.disposed).length;
    record('F782b_railing81_midbuild_throw_no_leak', created.length > 0 && leaked === 0, `created=${created.length} leaked=${leaked}`);
  } catch (e) {
    record('F782b_railing81_midbuild_throw_no_leak', false, 'threw: ' + e.message);
  }

  // F782c: InstancedMesh throw disposes mat + BoxGeometry created before it (0 leaks) & subsequent init succeeds
  try {
    let def = null;
    const created = [];
    const T = makeTHREE(created);
    const OrigIM = T.InstancedMesh;
    let failIM = true;
    T.InstancedMesh = function (...a) { if (failIM) throw new Error('boom:IM81'); return new OrigIM(...a); };
    new Function('YZW', 'window', 'THREE', s81)({ register(d) { def = d; } }, {}, T);
    def.init({ scene: new T.Group() });
    const leaked1 = created.filter(c => !c.obj.disposed).length;
    failIM = false;
    def.init({ scene: new T.Group() });
    def.dispose();
    const leaked2 = created.filter(c => !c.obj.disposed).length;
    record('F782c_railing81_im_throw_and_retry_clean', created.length >= 6 && leaked1 === 0 && leaked2 === 0, `created=${created.length} leaked1=${leaked1} leaked2=${leaked2}`);
  } catch (e) {
    record('F782c_railing81_im_throw_and_retry_clean', false, 'threw: ' + e.message);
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
    await page.screenshot({ path: path.join(SHOTS, 'dh186_world_after.jpg'), type: 'jpeg', quality: 75 });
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
  console.log(`\n=== DEEP HUNT R186 (${MODE}): ${pass}/${results.length} ===`);
  fs.writeFileSync(path.join(__dirname, `DEEP_HUNT_R186_${MODE.toUpperCase()}_RESULTS.json`), JSON.stringify({ mode: MODE, pass, total: results.length, results }, null, 2));
  process.exit(MODE === 'after' && pass !== results.length ? 1 : 0);
})();
