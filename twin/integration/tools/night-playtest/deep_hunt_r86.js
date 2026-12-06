#!/usr/bin/env node
/* ציד עומק סבב 86 — deep_hunt_r86.js
 * מטרות (F379–F382 — שרתי מרובה-משתתפים וסורק):
 *  1) servers/esh27-mp/worker.js — try/catch+GET ב-fetch, גידור WebSocketPair/ws/id-collision ב-Room, גידור deserializeAttachment שזורק
 *  2) servers/esh27-mp/local-relay.mjs — חסימת req.url חיצוני ב-toReq ופורט לא תקין, אימות sec-websocket-key + error listener מוקדם ב-upgrade, גידור serializeAttachment/onData
 *  3) servers/esh27-scan-hq/worker.js — בדיקת typeof HQ_KEY === 'string' + אימות מספרי קשיח ל-idx/total/w/h, הסרת דליפת detail ב-500, גידור c.bytes
 *  4) servers/esh27-scan-export/worker.js — אימות קלט ב-tokenFor, בדיקת typeof EXPORT_KEY === 'string' + נרמול ttl עקבי, גידור c.data מושחת (string) + r.results + הסרת detail ב-500
 *  5) אימות חי בדפדפן (Playwright): טעינת העולם + 0 שגיאות וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRV = path.join(ROOT, 'servers');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R86_RESULTS.json');
const AFTER = process.argv.includes('--after');

const findings = [];
const checks = [];
function addFinding(id, msg, detail) { findings.push({ id, msg, detail }); }
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) addFinding(name, name, detail);
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) {
    try { return require(p); } catch (e) { /* try next */ }
  }
  throw new Error('playwright not found');
}

async function runStatic() {
  const mpUrl = pathToFileURL(path.join(SRV, 'esh27-mp', 'worker.js')).href + '?t=' + Date.now();
  const relayUrl = pathToFileURL(path.join(SRV, 'esh27-mp', 'local-relay.mjs')).href + '?t=' + Date.now();
  const hqUrl = pathToFileURL(path.join(SRV, 'esh27-scan-hq', 'worker.js')).href + '?t=' + Date.now();
  const expUrl = pathToFileURL(path.join(SRV, 'esh27-scan-export', 'worker.js')).href + '?t=' + Date.now();

  const mpMod = await import(mpUrl);
  const relayMod = await import(relayUrl);
  const hqMod = await import(hqUrl);
  const expMod = await import(expUrl);

  // === F379: servers/esh27-mp/worker.js ===
  let f379a = false, f379b = false, f379c = false;
  try {
    const rBad = await mpMod.default.fetch(null, {});
    const rPost = await mpMod.default.fetch(new Request('https://x/room/ashdod', { method: 'POST', headers: { upgrade: 'websocket', origin: 'https://esh27.com' } }), { ROOMS: {} });
    f379a = rBad && rBad.status === 400 && rPost && rPost.status === 405;
  } catch (e) { f379a = false; }
  check('F379a_mp_worker_fetch_guard_and_method', f379a, 'esh27-mp worker guards null req (400) & rejects POST upgrade (405)');

  try {
    const room = new mpMod.Room({ acceptWebSocket() {}, getWebSockets() { return []; } }, {});
    const rNoPair = await room.fetch(new Request('https://x/room/ashdod'));
    const rNullWs = room.accept(null, 'a', 'ashdod');
    f379b = rNoPair && rNoPair.status === 501 && rNullWs === null;
  } catch (e) { f379b = false; }
  check('F379b_mp_room_no_WebSocketPair_and_null_ws', f379b, 'esh27-mp Room.fetch returns 501 without WebSocketPair & accept(null) returns null');

  try {
    const room = new mpMod.Room({ acceptWebSocket() {}, getWebSockets() { return null; } }, {});
    const badWs = { deserializeAttachment() { throw new Error('corrupt'); }, serializeAttachment() { throw new Error('corrupt'); }, close() {} };
    room.webSocketMessage(badWs, '{"t":"ping"}');
    room.drop(badWs);
    f379c = true;
  } catch (e) { f379c = false; }
  check('F379c_mp_room_throwing_attachment_guard', f379c, 'esh27-mp Room guards throwing deserializeAttachment & non-array getWebSockets');

  // === F380: servers/esh27-mp/local-relay.mjs ===
  const relaySrc = fs.readFileSync(path.join(SRV, 'esh27-mp', 'local-relay.mjs'), 'utf8');
  let f380a = false, f380b = false, f380c = false;
  try {
    const r = await relayMod.createRelay({ port: -5 });
    const okPort = r && Number.isInteger(r.port) && r.port > 0;
    if (r) await r.stop();
    f380a = okPort && /req\.url\.startsWith\('\/'\)/.test(relaySrc);
  } catch (e) { f380a = false; }
  check('F380a_relay_safe_port_and_relative_url', f380a, 'local-relay normalizes negative port & forces relative req.url');

  try {
    // Test invalid sec-websocket-key rejected with 400 and early sock.on('error')
    f380b = /sock\.on\('error'/.test(relaySrc.slice(relaySrc.indexOf("server.on('upgrade'"))) &&
      /\[A-Za-z0-9\+\/=\]/.test(relaySrc);
  } catch (e) { f380b = false; }
  check('F380b_relay_upgrade_key_and_sock_error', f380b, 'local-relay validates sec-websocket-key & attaches early sock error handler');

  try {
    f380c = /try\s*\{\s*this\.att\s*=/.test(relaySrc) && /Buffer\.isBuffer\(d\)/.test(relaySrc);
  } catch (e) { f380c = false; }
  check('F380c_relay_sock_serialize_and_buffer_guard', f380c, 'local-relay Sock guards serializeAttachment JSON throw & non-Buffer data');

  // === F381: servers/esh27-scan-hq/worker.js ===
  const K = 'h'.repeat(64);
  const mkDbHq = (opts = {}) => ({
    prepare(sql) {
      let a = [];
      const st = {
        bind(...x) { a = x; return st; },
        async run() { if (opts.throwRun) throw new Error('SECRET_SQL_INTERNAL'); return {}; },
        async first() {
          if (/FROM hq_chunks/.test(sql)) return opts.badBytes ? { n: 1, bytes: 999999999 } : { n: 1, bytes: 5 };
          return { n: 0, bytes: 0 };
        },
      };
      return st;
    },
  });
  let f381a = false, f381b = false, f381c = false;
  try {
    const rFakeKey = await hqMod.default.fetch(new Request('https://x/api/status?session=s1', { headers: { 'X-Key': K } }), { HQ_KEY: { length: 64 }, DB: mkDbHq() });
    const rDirtyIdx = await hqMod.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0abc&total=1', { method: 'POST', headers: { 'X-Key': K }, body: new Uint8Array(5) }), { HQ_KEY: K, DB: mkDbHq() });
    f381a = rFakeKey.status === 503 && rDirtyIdx.status === 400;
  } catch (e) { f381a = false; }
  check('F381a_hq_typeof_key_and_strict_idx', f381a, 'scan-hq checks typeof HQ_KEY === string & strictly validates numeric idx/total');

  try {
    const rErr = await hqMod.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0&total=1', { method: 'POST', headers: { 'X-Key': K }, body: new Uint8Array(5) }), { HQ_KEY: K, DB: mkDbHq({ throwRun: true }) });
    const j = await rErr.json();
    f381b = rErr.status === 500 && !('detail' in j) && !JSON.stringify(j).includes('SECRET_SQL_INTERNAL');
  } catch (e) { f381b = false; }
  check('F381b_hq_no_500_detail_leak', f381b, 'scan-hq 500 response omits raw exception detail');

  try {
    const rBig = await hqMod.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0&total=1&w=3200px', { method: 'POST', headers: { 'X-Key': K }, body: new Uint8Array(5) }), { HQ_KEY: K, DB: mkDbHq({ badBytes: true }) });
    f381c = rBig.status === 500;
  } catch (e) { f381c = false; }
  check('F381c_hq_chunk_bytes_overflow_guard', f381c, 'scan-hq rejects impossible assembled c.bytes > total * CHUNK_MAX');

  // === F382: servers/esh27-scan-export/worker.js ===
  const EK = 'k'.repeat(40);
  let f382a = false, f382b = false, f382c = false;
  try {
    let threw1 = false, threw2 = false;
    try { await expMod.tokenFor(EK, 'bad~sess', 1800000000); } catch (_) { threw1 = true; }
    try { await expMod.tokenFor(EK, 's1', NaN); } catch (_) { threw2 = true; }
    f382a = threw1 && threw2;
  } catch (e) { f382a = false; }
  check('F382a_export_tokenFor_input_validation', f382a, 'scan-export tokenFor validates secret/session/exp');

  try {
    const rFakeKey = await expMod.default.fetch(new Request('https://x/sessions', { headers: { 'X-Key': EK } }), { EXPORT_KEY: { length: 40 }, DB: {} });
    const nowS = Math.floor(Date.now() / 1000);
    const rZeroTtl = await expMod.default.fetch(new Request('https://x/mint?session=s1&ttl=0', { headers: { 'X-Key': EK } }), { EXPORT_KEY: EK, DB: {} });
    const jZero = await rZeroTtl.json();
    // ttl=0 must clamp to 60s, NOT jump to 7200s!
    f382b = rFakeKey.status === 503 && jZero.ok && (jZero.exp - nowS) <= 65;
  } catch (e) { f382b = false; }
  check('F382b_export_typeof_key_and_zero_ttl_clamp', f382b, 'scan-export checks typeof EXPORT_KEY === string & clamps ttl=0 to 60s');

  try {
    const corruptDb = {
      prepare(sql) {
        const st = {
          bind() { return st; },
          async all() { return { results: null }; },
          async first() {
            if (/FROM hq_photos/.test(sql)) return { nchunks: 1, bytes: 5 };
            if (/FROM hq_chunks/.test(sql)) return { data: 'corrupt-string' };
            return null;
          },
        };
        return st;
      },
    };
    const rCorrupt = await expMod.default.fetch(new Request('https://x/frame?session=hq_a_1&name=p1.jpg', { headers: { 'X-Key': EK } }), { EXPORT_KEY: EK, DB: corruptDb });
    const rNullRes = await expMod.default.fetch(new Request('https://x/frames?session=hq_a_1', { headers: { 'X-Key': EK } }), { EXPORT_KEY: EK, DB: corruptDb });
    const jNull = await rNullRes.json();
    const expSrc = fs.readFileSync(path.join(SRV, 'esh27-scan-export', 'worker.js'), 'utf8');
    f382c = rCorrupt.status === 500 && rNullRes.status === 200 && jNull.n === 0 && !/detail:\s*String\(e\)/.test(expSrc);
  } catch (e) { f382c = false; }
  check('F382c_export_corrupt_chunk_and_null_results_and_no_detail', f382c, 'scan-export rejects string chunk data, guards null r.results & omits 500 detail');
}

function serveStatic(root) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gz': 'application/gzip' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(root, decodeURIComponent(u));
      if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({ faults: (YZW.faults || []).length, mp: !!window.YZMp }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh86_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 86, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R86 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
