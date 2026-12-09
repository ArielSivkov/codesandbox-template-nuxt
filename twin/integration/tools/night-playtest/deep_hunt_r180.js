'use strict';
// Deep Hunt Round 180 — F755–F758 (esh27-accounts.worker.js, esh27-vision.worker.js, esh27-scan.worker.js, servers/esh27-scan-hq/worker.js)
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const phase = process.argv.includes('--before') ? 'before' : 'after';
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

function throwingObj(keys) {
  const o = {};
  for (const k of keys) Object.defineProperty(o, k, { enumerable: true, get() { throw new Error('boom:' + k); } });
  return o;
}

function makeFakeD1() {
  return {
    prepare() {
      return {
        bind() { return this; },
        async run() { return { success: true }; },
        async first() { return null; },
        async all() { return { results: [] }; },
      };
    },
  };
}

async function run() {
  const bust = '?r180=' + Date.now();
  const accMod = await import(pathToFileURL(path.join(TWIN, 'lab/cloud/esh27-accounts.worker.js')).href + bust);
  const visSrc = fs.readFileSync(path.join(TWIN, 'lab/cloud/esh27-vision.worker.js'), 'utf8');
  const scanMod = await import(pathToFileURL(path.join(TWIN, 'lab/cloud/esh27-scan.worker.js')).href + bust);
  const hqMod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-scan-hq/worker.js')).href + bust);

  // --- F755: lab/cloud/esh27-accounts.worker.js ---
  try {
    const r1 = await accMod.default.fetch(throwingObj(['url', 'method', 'headers']), { DB: makeFakeD1() });
    const r2 = await accMod.default.fetch({ url: 'https://acc.esh27.com/api/health', method: 'GET', headers: { get: () => '' } }, throwingObj(['DB']));
    const ok = !!r1 && r1.status >= 400 && !!r2 && r2.status >= 500;
    record('F755a_accounts_fetch_throwing_req_env', ok, `r1=${r1 && r1.status} r2=${r2 && r2.status}`);
  } catch (e) {
    record('F755a_accounts_fetch_throwing_req_env', false, 'threw: ' + e.message);
  }

  try {
    const db = makeFakeD1();
    const req = {
      url: 'https://acc.esh27.com/api/device',
      method: 'POST',
      headers: { get: () => '' },
      json: async () => ({ secret: 'a'.repeat(64), avatar: { height: Symbol('h') } }),
    };
    const r = await accMod.default.fetch(req, { DB: db });
    record('F755b_accounts_cleanAvatar_symbol_height', !!r && r.status === 200, 'status=' + (r && r.status));
  } catch (e) {
    record('F755b_accounts_cleanAvatar_symbol_height', false, 'threw: ' + e.message);
  }

  try {
    const db = makeFakeD1();
    // Missing req.headers on authenticated endpoint should return 401, not 500
    const r1 = await accMod.default.fetch({ url: 'https://acc.esh27.com/api/me', method: 'GET' }, { DB: db });
    // Circular state on PUT /api/profiles/:id returns 400, not 500
    const cyc = {}; cyc.self = cyc;
    const db2 = {
      prepare(sql) {
        return {
          bind() { return this; },
          async run() { return { success: true }; },
          async first() {
            if (sql.includes('FROM sessions')) return { user_id: 'u1', expires: Date.now() + 60000 };
            if (sql.includes('FROM profiles WHERE id=?')) return { id: 'a'.repeat(16) };
            return null;
          },
          async all() { return { results: [] }; },
        };
      },
    };
    const r2 = await accMod.default.fetch({
      url: 'https://acc.esh27.com/api/profiles/' + 'a'.repeat(16),
      method: 'PUT',
      headers: { get: k => k === 'authorization' ? 'Bearer ' + 'f'.repeat(64) : '' },
      json: async () => ({ state: cyc }),
    }, { DB: db2 });
    const ok = !!r1 && r1.status === 401 && !!r2 && r2.status === 400;
    record('F755c_accounts_missing_headers_and_circular_state', ok, `r1=${r1 && r1.status} r2=${r2 && r2.status}`);
  } catch (e) {
    record('F755c_accounts_missing_headers_and_circular_state', false, 'threw: ' + e.message);
  }

  // --- F756: lab/cloud/esh27-vision.worker.js ---
  // Load vision worker via dynamic import using temp copy only? No, test source + direct import if itm.js exists; let's check if direct import works or rewrite ./itm.js in scratch!
  const visModPath = path.join(TWIN, 'lab/cloud/esh27-vision.worker.js');
  let visMod = null;
  try {
    // esh27-vision imports './itm.js' which is deployed alongside it; write a tiny in-memory wrapper or check if itm.js exists in lab/cloud
    if (fs.existsSync(path.join(TWIN, 'lab/cloud/itm.js'))) {
      visMod = await import(pathToFileURL(visModPath).href + bust);
    }
  } catch (_) {}

  // F756a: fetch wraps req/env throwing getters inside try
  {
    let ok = false;
    if (visMod) {
      try {
        const r1 = await visMod.default.fetch(throwingObj(['url', 'method']), {});
        const r2 = await visMod.default.fetch({ url: 'https://v.esh27.com/status', method: 'GET' }, throwingObj(['KV']));
        ok = !!r1 && r1.status >= 400 && !!r2 && r2.status >= 500;
      } catch (_) {}
    } else {
      ok = /async\s+fetch\s*\(req,\s*env\)\s*\{\s*try\s*\{/.test(visSrc);
    }
    record('F756a_vision_fetch_try_wraps_req_env', ok, 'fetch try wraps req/env=' + ok);
  }

  // F756b: scheduled wraps env.KV & tick() in try/catch
  {
    let ok = false;
    if (visMod) {
      try {
        await visMod.default.scheduled({}, throwingObj(['KV']), {});
        await visMod.default.scheduled({}, { KV: { get: async () => { throw new Error('kv down'); }, list: async () => { throw new Error('kv down'); }, put: async () => {} } }, {});
        ok = true;
      } catch (_) {}
    } else {
      ok = /async\s+scheduled\s*\([^)]*\)\s*\{\s*try\s*\{[\s\S]{0,220}await\s+tick\(env\);[\s\S]{0,60}\}\s*catch/.test(visSrc);
    }
    record('F756b_vision_scheduled_isolates_kv_and_tick', ok, 'scheduled isolated=' + ok);
  }

  // F756c: viewPrompt guards non-array v.buildings & fuse guards Symbol confidence & kv.put throw
  {
    const vpOk = /function\s+viewPrompt\s*\(v\)\s*\{[\s\S]{0,160}Array\.isArray\(/.test(visSrc);
    const fuseOk = /async\s+function\s+fuse[\s\S]{0,1600}typeof\s+[^;]*!==\s*'symbol'[\s\S]{0,1800}try\s*\{\s*await\s+env\.KV\.put/.test(visSrc);
    record('F756c_vision_viewPrompt_and_fuse_hardened', vpOk && fuseOk, `vpOk=${vpOk} fuseOk=${fuseOk}`);
  }

  // --- F757: lab/cloud/esh27-scan.worker.js ---
  try {
    const r1 = await scanMod.default.fetch(throwingObj(['url', 'method', 'headers']), {}, {});
    record('F757a_scan_worker_throwing_req_inside_try', !!r1 && r1.status >= 400, 'status=' + (r1 && r1.status));
  } catch (e) {
    record('F757a_scan_worker_throwing_req_inside_try', false, 'threw: ' + e.message);
  }

  try {
    const r = await scanMod.default.fetch({ url: 'https://scan.esh27.com/api/ping', method: 'GET' }, { SCAN_KEY: 'k'.repeat(32) }, {});
    const body = r ? await r.json() : null;
    record('F757b_scan_worker_okKey_missing_headers', !!r && r.status === 200 && body && body.key_ok === false, `status=${r && r.status} body=${JSON.stringify(body)}`);
  } catch (e) {
    record('F757b_scan_worker_okKey_missing_headers', false, 'threw: ' + e.message);
  }

  try {
    // Base64url string containing '-' and '_' (exactly what scan_sw.js produces!)
    const metaObj = { note: '>>>???>>>', uploadedBy: 'sw-3.2.0' };
    const b64url = Buffer.from(JSON.stringify(metaObj), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const saved = new Map();
    const key = 'k'.repeat(32);
    const req = {
      url: 'https://scan.esh27.com/api/upload?session=s1&name=f1.jpg',
      method: 'POST',
      headers: { get: k => k === 'X-Key' ? key : k === 'X-Meta' ? b64url : null },
      arrayBuffer: async () => new Uint8Array(2000).buffer,
    };
    const r = await scanMod.default.fetch(req, { SCAN_KEY: key, SCAN: { put: async (k, v) => saved.set(k, v) } }, {});
    const storedMeta = saved.get('meta/s1/f1.jpg.json');
    const parsedMeta = storedMeta ? JSON.parse(storedMeta) : {};
    const ok = !!r && r.status === 200 && parsedMeta.uploadedBy === 'sw-3.2.0' && parsedMeta.note === '>>>???>>>';
    record('F757c_scan_worker_xmeta_base64url_decode', ok, `b64urlHasDashOrUnder=${/[-_]/.test(b64url)} storedMeta=${storedMeta}`);
  } catch (e) {
    record('F757c_scan_worker_xmeta_base64url_decode', false, 'threw: ' + e.message);
  }

  // --- F758: servers/esh27-scan-hq/worker.js ---
  try {
    const key = 'h'.repeat(32);
    const r1 = await hqMod.default.fetch({ url: 'https://hq.esh27.com/', method: 'POST', headers: { get: () => '' } }, { HQ_KEY: key, DB: makeFakeD1() });
    const r2 = await hqMod.default.fetch({ url: 'https://hq.esh27.com/api/status?session=s1', method: 'POST', headers: { get: k => k === 'X-Key' ? key : '' } }, { HQ_KEY: key, DB: makeFakeD1() });
    const ok = !!r1 && r1.status === 405 && !!r2 && r2.status === 405;
    record('F758a_scanhq_method_405_root_and_status', ok, `r1=${r1 && r1.status} r2=${r2 && r2.status}`);
  } catch (e) {
    record('F758a_scanhq_method_405_root_and_status', false, 'threw: ' + e.message);
  }

  try {
    const key = 'h'.repeat(32);
    const r = await hqMod.default.fetch({
      url: 'https://hq.esh27.com/api/status?session=foo..bar',
      method: 'GET',
      headers: { get: k => k === 'X-Key' ? key : '' },
    }, { HQ_KEY: key, DB: makeFakeD1() });
    record('F758b_scanhq_safeName_blocks_dotdot_substring', !!r && r.status === 400, 'status=' + (r && r.status));
  } catch (e) {
    record('F758b_scanhq_safeName_blocks_dotdot_substring', false, 'threw: ' + e.message);
  }

  try {
    const key = 'h'.repeat(32);
    const r = await hqMod.default.fetch({
      url: 'https://hq.esh27.com/api/chunk?session=s1&name=f1.jpg&idx=0&total=1',
      method: 'POST',
      headers: { get: k => k === 'X-Key' ? key : k === 'Content-Length' ? '-5' : '' },
      arrayBuffer: async () => null,
    }, { HQ_KEY: key, DB: makeFakeD1() });
    record('F758c_scanhq_null_body_returns_413_not_500', !!r && (r.status === 400 || r.status === 413), 'status=' + (r && r.status));
  } catch (e) {
    record('F758c_scanhq_null_body_returns_413_not_500', false, 'threw: ' + e.message);
  }

  if (phase === 'after') {
    const { chromium } = findPW();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream' };
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      const fp = path.join(WORLD, clean === '/' ? 'index.html' : clean);
      if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errs = [];
      page.on('pageerror', e => errs.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
      await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
      await page.screenshot({ path: path.join(SHOTS, 'dh180_world_after.jpg'), type: 'jpeg', quality: 80 });
      record('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
    } finally {
      await browser.close();
      srv.close();
    }
  }

  const passed = results.filter(r => r.pass).length;
  const total = results.length;
  console.log(`\n=== DEEP HUNT R180 (${phase}): ${passed}/${total} ===`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R180_RESULTS.json'), JSON.stringify({ round: 180, phase, passed, total, checks: results }, null, 2));
  process.exit(phase === 'after' && passed < total ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
