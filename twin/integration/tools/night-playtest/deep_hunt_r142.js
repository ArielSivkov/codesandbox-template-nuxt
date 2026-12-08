#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '../../../..');
const TWIN = path.join(ROOT, 'twin');
const WORLD = path.join(TWIN, 'integration/world');
const PHASE = process.argv.includes('--after') ? 'after' : 'before';
const RESULTS_FILE = path.join(__dirname, 'DEEP_HUNT_R142_RESULTS.json');
const SHOTS = path.join(__dirname, 'shots');

const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail: String(detail || '') });
  console.log((pass ? 'PASS' : 'FAIL') + ' [' + name + '] ' + (detail || ''));
}

function findPW() {
  for (const p of ['C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'playwright', 'playwright-core']) {
    try { return require(p); } catch (_) {}
  }
  throw new Error('Playwright not found');
}

function sendRawWsFrame(port, frameBuf) {
  return new Promise((resolve) => {
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(port, '127.0.0.1');
    let upgraded = false;
    let buf = Buffer.alloc(0);
    let closeCode = null;
    const done = (res) => {
      try { sock.destroy(); } catch (_) {}
      resolve(res);
    };
    const timer = setTimeout(() => done({ upgraded, closeCode, timeout: true }), 2500);
    sock.on('connect', () => {
      sock.write(
        `GET /room/r142test?n=tester HTTP/1.1\r\n` +
        `Host: 127.0.0.1:${port}\r\n` +
        `Origin: http://127.0.0.1:${port}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\n` +
        `Sec-WebSocket-Version: 13\r\n\r\n`
      );
    });
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx >= 0) {
          upgraded = buf.subarray(0, idx).toString('utf8').includes('101 ');
          buf = buf.subarray(idx + 4);
          if (upgraded) sock.write(frameBuf);
          else { clearTimeout(timer); done({ upgraded: false, closeCode: null }); return; }
        }
      }
      if (upgraded) {
        while (buf.length >= 2) {
          const op = buf[0] & 0x0f;
          let len = buf[1] & 0x7f;
          let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
          else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
          if (buf.length < off + len) break;
          const payload = buf.subarray(off, off + len);
          buf = buf.subarray(off + len);
          if (op === 8) {
            closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
            clearTimeout(timer);
            done({ upgraded: true, closeCode });
            return;
          }
        }
      }
    });
    sock.on('close', () => { clearTimeout(timer); done({ upgraded, closeCode }); });
    sock.on('error', () => { clearTimeout(timer); done({ upgraded, closeCode }); });
  });
}

function makeMaskedFrame(fin, op, payloadBuf) {
  const mask = Buffer.from([1, 2, 3, 4]);
  const n = payloadBuf.length;
  let hdr;
  if (n < 126) hdr = Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | n]);
  else hdr = Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | 126, (n >> 8) & 255, n & 255]);
  const masked = Buffer.alloc(n);
  for (let i = 0; i < n; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
  return Buffer.concat([hdr, mask, masked]);
}

async function runLive() {
  if (PHASE !== 'after') return;
  let chromium;
  try { ({ chromium } = findPW()); } catch (_) {
    check('LIVE_world_clean', false, 'playwright missing');
    return;
  }
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const p = path.join(WORLD, u === '/' ? 'index.html' : u.replace(/^\/+/, ''));
    if (!p.startsWith(WORLD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(t)) errs.push(t); } });
    await page.goto(`http://127.0.0.1:${port}/?tier=low&lat=31.7945&lon=34.6458`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3500);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('הדמות')); if (b) b.click(); });
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => ({ faults: (window.YZW && window.YZW.faults && window.YZW.faults.length) || 0 }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh142_world_after.jpg'), type: 'jpeg', quality: 80 });
    check('LIVE_world_clean', errs.length === 0 && ok.faults === 0, JSON.stringify(ok) + (errs.length ? ' errs=' + errs.join('|') : ''));
  } catch (e) {
    check('LIVE_world_clean', false, String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.close();
  }
}

(async () => {
  const q = '?t=' + Date.now();

  // ---- F603: servers/esh27-mp/worker.js ----
  {
    const mp = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-mp/worker.js')).href + q);
    let aOk = false, bOk = false, cOk = false;
    try {
      const symRes = mp.cleanName(Symbol('x'));
      aOk = symRes === '' && Object.isFrozen(mp.LIMITS);
    } catch (_) {}
    check('F603a_mp_worker_cleanName_symbol_and_limits_frozen', aOk, `aOk=${aOk}`);

    try {
      const rBad = await mp.default.fetch({ url: 'not-a-valid-url', method: 'GET', headers: new Headers() }, {});
      const rPostHealth = await mp.default.fetch(new Request('https://mp.esh27.com/health', { method: 'POST' }), {});
      const rGetHealth = await mp.default.fetch(new Request('https://mp.esh27.com/health', { method: 'GET' }), {});
      bOk = rBad.status === 400 && rPostHealth.status === 405 && rGetHealth.status === 200 &&
        (rGetHealth.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff';
    } catch (_) {}
    check('F603b_mp_worker_bad_url_400_health_405_nosniff', bOk, `bOk=${bOk}`);

    try {
      const throwCtx = {
        getWebSockets() { throw new Error('boom'); },
        acceptWebSocket() { throw new Error('accept boom'); },
      };
      const room = new mp.Room(throwCtx, {});
      const socks = room._sockets();
      const acc = room.accept({ serializeAttachment() {}, send() {}, close() {} }, 'a', 'r');
      const rBad = await room.fetch({ url: '::bad::', method: 'GET', headers: new Headers() });
      cOk = Array.isArray(socks) && socks.length === 0 && acc === null && rBad.status === 400;
    } catch (_) {}
    check('F603c_mp_worker_room_bad_url_400_and_throwing_ctx_safe', cOk, `cOk=${cOk}`);
  }

  // ---- F604: servers/esh27-mp/local-relay.mjs ----
  {
    const relayMod = await import(pathToFileURL(path.join(TWIN, 'servers/esh27-mp/local-relay.mjs')).href + q);
    let aOk = false, bOk = false, cOk = false;
    let relay;
    try {
      relay = await relayMod.createRelay({ port: 0, host: '127.0.0.1' });
      const stPostHealth = await new Promise((res, rej) => {
        const req = http.request({ host: '127.0.0.1', port: relay.port, path: '/health', method: 'POST' }, r => { r.resume(); res(r.statusCode); });
        req.on('error', rej); req.end();
      });
      const stPostRoom = await new Promise((res, rej) => {
        const req = http.request({ host: '127.0.0.1', port: relay.port, path: '/room/test1', method: 'POST' }, r => { r.resume(); res(r.statusCode); });
        req.on('error', rej); req.end();
      });
      aOk = stPostHealth === 405 && stPostRoom === 405;
    } catch (_) {}
    check('F604a_local_relay_preserves_http_method_405', aOk, `aOk=${aOk}`);

    try {
      if (relay) {
        const fragPing = makeMaskedFrame(false, 9, Buffer.from('hi'));
        const bigPing = makeMaskedFrame(true, 9, Buffer.alloc(126, 0x41));
        const r1 = await sendRawWsFrame(relay.port, fragPing);
        const r2 = await sendRawWsFrame(relay.port, bigPing);
        bOk = r1.upgraded && r1.closeCode === 1002 && r2.upgraded && r2.closeCode === 1002;
      }
    } catch (_) {}
    check('F604b_local_relay_rejects_oversized_or_fragmented_control_frame', bOk, `bOk=${bOk}`);

    try {
      let rsvOk = false;
      if (relay) {
        const rsvFrame = makeMaskedFrame(true, 1, Buffer.from('{"t":"ping"}'));
        rsvFrame[0] |= 0x40; // RSV1 set without extension -> RFC 6455 §5.2 requires 1002
        const rr = await sendRawWsFrame(relay.port, rsvFrame);
        rsvOk = rr.upgraded && rr.closeCode === 1002;
        await relay.stop(); await relay.stop();
      }
      const r2 = await relayMod.createRelay({ host: Symbol('h'), port: 0 });
      const k = r2.kick(Symbol('r'), 'x');
      const f = r2.freeze(Symbol('r'), 'x');
      await r2.stop();
      await r2.stop();
      cOk = rsvOk && k === false && f === false && r2.url.startsWith('ws://127.0.0.1:');
    } catch (_) {}
    check('F604c_local_relay_rejects_rsv_bits_1002_and_stop_idempotent', cOk, `cOk=${cOk}`);
  }

  // ---- F605: pipeline/worker/worker.js ----
  {
    const pw = (await import(pathToFileURL(path.join(TWIN, 'pipeline/worker/worker.js')).href + q)).default;
    let aOk = false, bOk = false, cOk = false;
    try {
      let jsonCalled = false;
      const bigReq = {
        url: 'https://yazam.esh27.com/map-data/api/corrections',
        method: 'POST',
        headers: new Headers({ origin: 'https://yazam.esh27.com', 'content-length': '99999999' }),
        json: async () => { jsonCalled = true; return { osm_id: '123', floors: 4 }; },
      };
      const r1 = await pw.fetch(bigReq, { BUCKET: { put: async () => {} } });
      const symReq = {
        url: 'https://yazam.esh27.com/map-data/api/corrections',
        method: 'POST',
        headers: new Headers({ origin: 'https://yazam.esh27.com' }),
        json: async () => ({ osm_id: Symbol('s'), floors: 4 }),
      };
      const r2 = await pw.fetch(symReq, { BUCKET: { put: async () => {} } });
      aOk = r1.status === 413 && !jsonCalled && r2.status === 400;
    } catch (_) {}
    check('F605a_pipeline_worker_prechecks_content_length_and_symbol_osm_id', aOk, `aOk=${aOk}`);

    try {
      const env = { BUCKET: { list: async () => ({ objects: [], truncated: false }), get: async () => null }, EXPORT_TOKEN: 'tok-secret-123' };
      const rFeb31 = await pw.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections/export?since=2026-02-31', {
        headers: { authorization: 'Bearer tok-secret-123' },
      }), env);
      const rGetCorr = await pw.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections', { method: 'GET' }), env);
      bOk = rFeb31.status === 400 && rGetCorr.status === 405 &&
        (rFeb31.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff' &&
        (rFeb31.headers.get('cache-control') || '').toLowerCase().includes('no-store');
    } catch (_) {}
    check('F605b_pipeline_worker_rejects_impossible_since_date_and_get_corrections_405', bOk, `bOk=${bOk}`);

    try {
      const prevCaches = globalThis.caches;
      globalThis.caches = {
        default: {
          async match() { throw new Error('cache down'); },
          async put() { throw new Error('cache write down'); },
        },
      };
      try {
        const env = { BUCKET: { get: async () => ({ body: '{"ok":true}', httpEtag: '"e1"' }) } };
        const r = await pw.fetch(new Request('https://yazam.esh27.com/map-data/index.json'), env);
        cOk = r.status === 200;
      } finally {
        if (prevCaches === undefined) delete globalThis.caches;
        else globalThis.caches = prevCaches;
      }
    } catch (_) {}
    check('F605c_pipeline_worker_throwing_cache_degrades_gracefully', cOk, `cOk=${cOk}`);
  }

  // ---- F606: npc/worker/llm-proxy.js ----
  {
    const lp = (await import(pathToFileURL(path.join(TWIN, 'npc/worker/llm-proxy.js')).href + q)).default;
    let aOk = false, bOk = false, cOk = false;
    try {
      let jsonCalled = false;
      const bigReq = {
        method: 'POST',
        headers: new Headers({ origin: 'https://esh27.com', 'cf-connecting-ip': '10.0.142.1', 'content-length': '999999' }),
        json: async () => { jsonCalled = true; return { role: 'מצילה', q: 'שלום' }; },
      };
      const r1 = await lp.fetch(bigReq, { AI: { run: async () => ({ response: 'שלום' }) } });
      aOk = r1.status === 413 && !jsonCalled &&
        (r1.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff' &&
        (r1.headers.get('cache-control') || '').toLowerCase().includes('no-store');
    } catch (_) {}
    check('F606a_llm_proxy_prechecks_content_length_and_security_headers', aOk, `aOk=${aOk}`);

    try {
      const rThrow = await lp.fetch({ method: 'POST', headers: { get() { throw new Error('hdr'); } } }, {});
      const rSymAi = await lp.fetch(new Request('https://llm.esh27.com/', {
        method: 'POST',
        headers: { origin: 'https://esh27.com', 'content-type': 'application/json', 'cf-connecting-ip': '10.0.142.2' },
        body: JSON.stringify({ role: 'מצילה', q: 'מה המצב בים?' }),
      }), { AI: { run: async () => ({ response: Symbol('sym') }) } });
      const j = rSymAi.status === 200 ? await rSymAi.json() : null;
      bOk = rThrow.status === 400 && rSymAi.status === 200 && j && j.answer === '';
    } catch (_) {}
    check('F606b_llm_proxy_throwing_headers_and_symbol_ai_response_safe', bOk, `bOk=${bOk}`);

    try {
      const rEvil = await lp.fetch(new Request('https://llm.esh27.com/', {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'cf-connecting-ip': '10.0.142.3' },
      }), {});
      const rGet = await lp.fetch(new Request('https://llm.esh27.com/', {
        method: 'GET',
        headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '10.0.142.4' },
      }), {});
      cOk = rEvil.status === 403 && !rEvil.headers.get('access-control-allow-origin') && rGet.status === 405;
    } catch (_) {}
    check('F606c_llm_proxy_disallowed_origin_no_cors_leak_and_non_post_405', cOk, `cOk=${cOk}`);
  }

  await runLive();
  const passCount = checks.filter(c => c.pass).length;
  const failCount = checks.length - passCount;
  fs.writeFileSync(RESULTS_FILE, JSON.stringify({ round: 142, phase: PHASE, passCount, failCount, checks }, null, 2));
  console.log(`\nDEEP_HUNT_R142 (${PHASE}): ${passCount}/${checks.length} PASS, ${failCount} FAIL`);
  process.exit(PHASE === 'after' && failCount > 0 ? 1 : 0);
})();
