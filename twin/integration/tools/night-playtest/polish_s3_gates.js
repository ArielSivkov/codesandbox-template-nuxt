'use strict';
// Stage 3 (POLISH): בדיקת כל שערי התפריט והערים — nat=0 (הודעה ברורה בלי קריסה) + ערים אמיתיות עם קרקע ובניינים (altitude > 0).
const fs = require('fs');
const http = require('http');
const path = require('path');
const { launchBrowser } = require('./_pw');

const TWIN_ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT_JSON = path.join(__dirname, 'POLISH_S3_GATES.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const NAT_CITIES = [
  { id: 'ashdod-home', name: 'אשדוד (רחוב הארז)', lat: 31.7972, lon: 34.6512 },
  { id: 'telaviv', name: 'תל אביב (כיכר רבין)', lat: 32.0809, lon: 34.7806 },
  { id: 'rishon', name: 'ראשון לציון (מרכז)', lat: 31.9730, lon: 34.7925 },
  { id: 'rehovot', name: 'רחובות (מכון ויצמן)', lat: 31.8928, lon: 34.8113 },
  { id: 'yavne', name: 'יבנה (מרכז)', lat: 31.8780, lon: 34.7398 },
  { id: 'modiin', name: 'מודיעין (מרכז העיר)', lat: 31.8969, lon: 35.0104 },
];

(async () => {
  const srv = await startServer(TWIN_ROOT);
  const browser = await launchBrowser();

  const findings = [];
  const results = { nat0Gates: [], natCities: [], menuChecks: {} };

  try {
    // Part A: nat=0 mode — test menu rendering & EVERY gate in YZGates.GATES
    const ctxA = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
    const pageA = await ctxA.newPage();
    const errsA = [];
    pageA.on('pageerror', e => errsA.push('PAGEERR: ' + e.message));
    pageA.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errsA.push('CONSOLE: ' + m.text()); });

    await pageA.goto(`http://127.0.0.1:${srv.port}/integration/world/index.html?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await pageA.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZGates, null, { timeout: 35000 });
    await pageA.waitForTimeout(500);

    // Open menu twice to verify #yzGatesRow renders all 8 gates and never duplicates
    await pageA.click('#bMenu');
    await pageA.waitForTimeout(200);
    const menu1 = await pageA.evaluate(() => ({
      rows: document.querySelectorAll('#yzGatesRow').length,
      btns: [...document.querySelectorAll('#yzGatesRow [data-gate]')].map(b => b.dataset.gate),
      expected: YZGates.GATES.map(g => g.id),
    }));
    await pageA.click('#menuX');
    await pageA.waitForTimeout(150);
    await pageA.click('#bMenu');
    await pageA.waitForTimeout(200);
    const menu2Rows = await pageA.evaluate(() => document.querySelectorAll('#yzGatesRow').length);
    results.menuChecks = { rows1: menu1.rows, rows2: menu2Rows, btnCount: menu1.btns.length, expectedCount: menu1.expected.length };
    if (menu1.rows !== 1 || menu2Rows !== 1) findings.push({ area: 'menu', issue: 'GATES_ROW_COUNT', menu1, menu2Rows });
    if (menu1.btns.length !== menu1.expected.length) findings.push({ area: 'menu', issue: 'GATES_BTN_MISMATCH', menu1 });
    await pageA.screenshot({ path: path.join(SHOTS_DIR, 's3_menu_gates.jpg'), type: 'jpeg', quality: 65 });
    await pageA.click('#menuX');

    // Test every gate button in nat=0: must return out-of-bounds + show Hebrew notice + keep altitude > 0
    for (const gateId of menu1.expected) {
      const r = await pageA.evaluate(async id => {
        const box = document.getElementById('yzNotices');
        if (box) box.innerHTML = '';
        const res = await YZGates.go(id);
        const noticeText = (document.getElementById('yzNotices')?.textContent || '').trim();
        const p = YZW.world.player.pos;
        const g = YZW.world.data.H(p.x, p.z);
        return { id, res, noticeText, finite: Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), ground: +g.toFixed(1) };
      }, gateId);
      results.nat0Gates.push(r);
      if (!r.res || r.res.ok !== false || r.res.why !== 'out-of-bounds') findings.push({ area: 'nat0', gate: gateId, issue: 'WRONG_RESULT', r });
      if (!r.noticeText.includes('מחוץ לאזור הנתונים')) findings.push({ area: 'nat0', gate: gateId, issue: 'MISSING_NAT0_NOTICE', noticeText: r.noticeText });
      if (!r.finite || !(r.ground > 0)) findings.push({ area: 'nat0', gate: gateId, issue: 'CORRUPTED_POS', r });
    }

    // Unknown gate test
    const unk = await pageA.evaluate(async () => {
      const box = document.getElementById('yzNotices'); if (box) box.innerHTML = '';
      const res = await YZGates.go('no-such-gate');
      return { res, noticeText: (document.getElementById('yzNotices')?.textContent || '').trim() };
    });
    if (!unk.res || unk.res.why !== 'unknown-gate' || !unk.noticeText.includes('אין שער')) {
      findings.push({ area: 'nat0', issue: 'UNKNOWN_GATE_BAD', unk });
    }
    const faultsA = await pageA.evaluate(() => YZW.faults.slice());
    if (faultsA.length || errsA.length) findings.push({ area: 'nat0', issue: 'ERRORS', faultsA, errsA });
    await ctxA.close();

    // Part B: Real national tiles via natbase=/data/nat-sample/
    const ctxB = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
    const pageB = await ctxB.newPage();
    const errsB = [];
    pageB.on('pageerror', e => errsB.push('PAGEERR: ' + e.message));
    pageB.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errsB.push('CONSOLE: ' + m.text()); });

    await pageB.goto(`http://127.0.0.1:${srv.port}/integration/world/index.html?auto&tier=medium&nointro&natbase=/data/nat-sample/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await pageB.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZGates, null, { timeout: 35000 });
    await pageB.waitForTimeout(800);

    for (const c of NAT_CITIES) {
      const r = await pageB.evaluate(async city => {
        const res = await YZGates.go({ id: city.id, name: city.name, lat: city.lat, lon: city.lon, face: 0 });
        await new Promise(k => setTimeout(k, 800));
        const W = YZW.world, p = W.player.pos;
        const ground = +W.data.H(p.x, p.z).toFixed(1);
        const nearBlds = W.data.near ? W.data.near(p.x, p.z, 220).length : 0;
        const finite = [p.x, p.y, p.z].every(Number.isFinite);
        return { id: city.id, name: city.name, res, ground, y: +p.y.toFixed(1), nearBlds, finite };
      }, c);
      results.natCities.push(r);
      if (!r.res || !r.res.ok || !r.finite || !(r.ground > 0) || !(r.nearBlds > 0)) {
        findings.push({ area: 'natCities', city: c.id, issue: 'CITY_LOAD_FAIL', r });
      }
      if (c.id === 'telaviv' || c.id === 'modiin') {
        await pageB.screenshot({ path: path.join(SHOTS_DIR, `s3_city_${c.id}.jpg`), type: 'jpeg', quality: 65 });
      }
    }
    const faultsB = await pageB.evaluate(() => YZW.faults.slice());
    if (faultsB.length || errsB.length) findings.push({ area: 'natCities', issue: 'ERRORS', faultsB, errsB });
    await ctxB.close();

    const out = { ts: new Date().toISOString(), findingsCount: findings.length, results, findings };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ findingsCount: findings.length, menuChecks: results.menuChecks, nat0Count: results.nat0Gates.length, natCitiesCount: results.natCities.length, findings }, null, 2));
  } finally {
    await browser.close();
    srv.server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
