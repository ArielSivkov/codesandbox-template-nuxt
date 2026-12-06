#!/usr/bin/env node
'use strict';
/**
 * deep_hunt_r121.js — Round 121 TDD Deep Hunt (F519–F522)
 * Targets:
 *   F519: twin/lab/cloud/esh27-accounts.worker.js
 *   F520: twin/lab/cloud/esh27-scan.worker.js
 *   F521: twin/lab/cloud/esh27-vision.worker.js
 *   F522: twin/lab/cloud/frustum.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../..');
const WORLD = path.join(ROOT, 'integration/world');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

async function runNodeChecks() {
  const results = [];
  const check = (id, pass, detail) => results.push({ id, pass: !!pass, detail });

  // ---- F519: lab/cloud/esh27-accounts.worker.js ----
  {
    const mod = await import(pathToFileURL(path.join(ROOT, 'lab/cloud/esh27-accounts.worker.js')).href + '?t=' + Date.now());
    const W = mod.default;
    let pbkdfQueries = 0;
    const fakeDB = {
      prepare(q) {
        const st = {
          bind() { return st; },
          async run() { return {}; },
          async first() {
            if (/SELECT id, pw_hash/.test(q)) { pbkdfQueries++; return { id: 'u1', pw_hash: '0'.repeat(64), pw_salt: 's1' }; }
            return null;
          },
          async all() { return { results: [] }; },
        };
        return st;
      },
    };
    const env = { DB: fakeDB };

    // F519a: /api/login rejects >256-char password & non-string username/password BEFORE hitting PBKDF2
    const rLong = await W.fetch(new Request('https://x/api/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'a'.repeat(500) }),
    }), env);
    const rArr = await W.fetch(new Request('https://x/api/signup', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: ['alice'], password: 'Secret-pass-1' }),
    }), env);
    check('F519a_accounts_login_dos_and_type_guard', rLong.status === 400 && pbkdfQueries === 0 && rArr.status === 400,
      `rLong=${rLong.status} pbkdfQueries=${pbkdfQueries} rArr=${rArr.status}`);

    // F519b: /api/health rejects POST (405) and malformed/null req handled cleanly
    const rPostHealth = await W.fetch(new Request('https://x/api/health', { method: 'POST' }), env);
    let nullReqStatus = 0;
    try { const rn = await W.fetch(null, env); nullReqStatus = rn.status; } catch (_) { nullReqStatus = -1; }
    check('F519b_accounts_method_and_null_req', rPostHealth.status === 405 && nullReqStatus === 400,
      `postHealth=${rPostHealth.status} nullReq=${nullReqStatus}`);

    // F519c: /api/google rejects empty or >8192 credential before outbound fetch
    let fetchCalled = false;
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => { fetchCalled = true; return new Response('{}', { status: 200 }); };
    try {
      const rG = await W.fetch(new Request('https://x/api/google', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: '' }),
      }), { DB: fakeDB, GOOGLE_CLIENT_ID: 'cid-123' });
      const rBig = await W.fetch(new Request('https://x/api/google', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: 'x'.repeat(9000) }),
      }), { DB: fakeDB, GOOGLE_CLIENT_ID: 'cid-123' });
      check('F519c_accounts_google_cred_guard', rG.status === 400 && rBig.status === 400 && !fetchCalled,
        `rG=${rG.status} rBig=${rBig.status} fetchCalled=${fetchCalled}`);
    } finally {
      globalThis.fetch = origFetch;
    }
  }

  // ---- F520: lab/cloud/esh27-scan.worker.js ----
  {
    const mod = await import(pathToFileURL(path.join(ROOT, 'lab/cloud/esh27-scan.worker.js')).href + '?t=' + Date.now());
    const W = mod.default;
    const env = { SCAN_KEY: 'k-secret-1234', SCAN: { async put() { throw new Error('kv down'); } } };

    // F520a: /api/upload rejects Content-Length > 24MB before reading arrayBuffer()
    let abCalled = false;
    const fakeReq = {
      url: 'https://scan.esh27.com/api/upload?session=s1&name=a.jpg',
      method: 'POST',
      headers: new Headers({ 'X-Key': 'k-secret-1234', 'Content-Length': '99999999' }),
      async arrayBuffer() { abCalled = true; return new ArrayBuffer(2000); },
    };
    let rBigStatus = 0;
    try { const rBig = await W.fetch(fakeReq, env); rBigStatus = rBig.status; } catch (_) { rBigStatus = -1; }
    check('F520a_scan_content_length_guard', rBigStatus === 413 && !abCalled, `status=${rBigStatus} abCalled=${abCalled}`);

    // F520b: POST / and POST /api/ping rejected with 405; /api/ping sets cache-control: no-store
    let postRootStatus = 0, postPingStatus = 0, pingCc = '';
    try { postRootStatus = (await W.fetch(new Request('https://scan.esh27.com/', { method: 'POST' }), env)).status; } catch (_) { postRootStatus = -1; }
    try { const rPing = await W.fetch(new Request('https://scan.esh27.com/api/ping', { method: 'GET' }), env); pingCc = rPing.headers.get('cache-control') || ''; } catch (_) {}
    try { postPingStatus = (await W.fetch(new Request('https://scan.esh27.com/api/ping', { method: 'POST' }), env)).status; } catch (_) { postPingStatus = -1; }
    check('F520b_scan_method_and_nostore',
      postRootStatus === 405 && postPingStatus === 405 && /no-store/i.test(pingCc),
      `postRoot=${postRootStatus} postPing=${postPingStatus} cc=${pingCc}`);

    // F520c: KV put failure returns 503 cleanly instead of unhandled throw
    let kvStatus = 0;
    try {
      const rKv = await W.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', {
        method: 'POST', headers: { 'X-Key': 'k-secret-1234' }, body: new Uint8Array(1500),
      }), env);
      kvStatus = rKv.status;
    } catch (_) { kvStatus = -1; }
    check('F520c_scan_kv_put_error_503', kvStatus === 503, `kvStatus=${kvStatus}`);
  }

  // ---- F521: lab/cloud/esh27-vision.worker.js ----
  {
    const src = fs.readFileSync(path.join(ROOT, 'lab/cloud/esh27-vision.worker.js'), 'utf8');
    // F521a: SSRF URL allowlist guard for runPhoto/runCode remote fetches
    const hasSafeUrl = /function\s+isSafeRemoteUrl|SAFE_HOSTS|raw\.githubusercontent\.com/.test(src) && /isSafeRemoteUrl\(/.test(src);
    check('F521a_vision_ssrf_allowlist', hasSafeUrl, `hasSafeUrl=${hasSafeUrl}`);

    // F521b: syncPhotos validates Array.isArray + entry shape; ashKeys guards non-array KV JSON
    const hasSyncArr = /Array\.isArray\(files\)|Array\.isArray\(list\)/.test(src) && /typeof f\.name !== 'string'/.test(src);
    const hasAshArr = /Array\.isArray\(parsed\)/.test(src) || /Array\.isArray\(arr\)/.test(src);
    check('F521b_vision_sync_and_ashkeys_guards', hasSyncArr && hasAshArr, `syncArr=${hasSyncArr} ashArr=${hasAshArr}`);

    // F521c: fetch() enforces GET/HEAD (405 on POST) and sets cache-control: no-store + try/catch
    const hasMethod405 = /req\.method !== 'GET' && req\.method !== 'HEAD'/.test(src) && /405/.test(src);
    const hasNoStore = /'cache-control':\s*'no-store'/.test(src);
    check('F521c_vision_method_405_and_nostore', hasMethod405 && hasNoStore, `method405=${hasMethod405} noStore=${hasNoStore}`);
  }

  // ---- F522: lab/cloud/frustum.js ----
  {
    const mod = await import(pathToFileURL(path.join(ROOT, 'lab/cloud/frustum.js')).href + '?t=' + Date.now());

    // F522a: OFFSET is frozen
    check('F522a_frustum_offset_frozen', Object.isFrozen(mod.OFFSET), `frozen=${Object.isFrozen(mod.OFFSET)}`);

    // F522b: wgs84ToItm rejects out-of-range lat/lon & isolates throwing ITM
    const prevItm = globalThis.ITM;
    let outRangeOk = false, throwOk = false;
    try {
      globalThis.ITM = { wgs84ToItm() { throw new Error('boom'); } };
      const rThrow = mod.wgs84ToItm(31.8, 34.65);
      throwOk = rThrow && rThrow.E === 0 && rThrow.N === 0;
      globalThis.ITM = { wgs84ToItm() { return { E: 999, N: 999 }; } };
      const rOob = mod.wgs84ToItm(95, 200);
      outRangeOk = rOob && rOob.E === 0 && rOob.N === 0;
    } catch (_) { throwOk = false; outRangeOk = false; }
    finally { globalThis.ITM = prevItm; }
    check('F522b_frustum_wgs84_range_and_throw', outRangeOk && throwOk, `outRangeOk=${outRangeOk} throwOk=${throwOk}`);

    // F522c: visible() handles non-iterable t.b / non-array b.r; hfovDeg handles 1e308 overflow
    let visOk = false, hfovOk = false;
    try {
      const m = new Map([['k1', { o: [0, 0], b: 12345 }], ['k2', { o: [0, 0], b: [{ i: 'b1', r: 'bad' }] }]]);
      const res = mod.visible(m, { E: 0, N: 0, heading: 0, hfov: 60 }, { range: 1e12 });
      visOk = Array.isArray(res) && res.length === 0;
      const hf = mod.hfovDeg(1e308, 1e308, 24);
      hfovOk = Number.isFinite(hf) && hf > 0 && hf < 180;
    } catch (_) { visOk = false; hfovOk = false; }
    check('F522c_frustum_noniterable_and_hfov_overflow', visOk && hfovOk, `visOk=${visOk} hfovOk=${hfovOk}`);
  }

  return results;
}

async function runLiveCheck() {
  const { chromium } = findPW();
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const br = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
  await pg.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await pg.waitForTimeout(3500);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
  await pg.waitForTimeout(2500);
  const st = await pg.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0, mode: window.YZW && window.YZW.mode && window.YZW.mode() }));
  const shot = path.join(__dirname, 'shots', `dh121_world_${MODE}.jpg`);
  fs.mkdirSync(path.dirname(shot), { recursive: true });
  await pg.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  await br.close(); srv.close();
  return { pass: errs.length === 0 && st.faults === 0, errs, st, shot };
}

(async () => {
  const checks = await runNodeChecks();
  if (MODE === 'after') {
    const live = await runLiveCheck();
    checks.push({ id: 'LIVE_world_clean', pass: live.pass, detail: JSON.stringify(live.st) + (live.errs.length ? ' errs=' + live.errs.join('|') : '') });
  }
  const passed = checks.filter(c => c.pass).length;
  const failed = checks.length - passed;
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} [${c.id}] ${c.detail}`);
  console.log(`\nDEEP_HUNT_R121 (${MODE}): ${passed}/${checks.length} PASS, ${failed} FAIL`);
  fs.writeFileSync(path.join(__dirname, 'DEEP_HUNT_R121_RESULTS.json'), JSON.stringify({ mode: MODE, passed, failed, checks }, null, 2));
  process.exit(failed ? 1 : 0);
})();
