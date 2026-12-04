/**
 * deep_hunt_r54.js — Round 54 Deep Hunt (F251–F254)
 * Covers 4 clusters across 8 live world adapters + live Playwright browser checks:
 *   F251: adapters/67-globe.js & adapters/40-dev.js
 *   F252: adapters/64-map.js & adapters/69-gates.js
 *   F253: adapters/65-multiplayer.js (synced 2x) & adapters/66-wanted.js
 *   F254: adapters/60-account.js & adapters/58-npc.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const TWIN = path.resolve(__dirname, '../../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const AD = path.join(WORLD, 'adapters');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R54_RESULTS.json');
const MODE = process.argv.includes('--after') ? 'after' : 'before';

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

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gz': 'application/gzip',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2',
};

function startServer(rootDir) {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(u).replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      let fp = path.join(rootDir, rel);
      if (!fp.startsWith(rootDir)) { res.statusCode = 403; return res.end('forbidden'); }
      fs.stat(fp, (err, st) => {
        if (err || !st.isFile()) { res.statusCode = 404; return res.end('not found'); }
        const ext = path.extname(fp).toLowerCase();
        res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
        fs.createReadStream(fp).pipe(res);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

const results = [];
function check(group, name, ok, detail) {
  results.push({ group, name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FINDING') + ` [${group}/${name}] ${detail || ''}`);
}

async function main() {
  const globeSrc = fs.readFileSync(path.join(AD, '67-globe.js'), 'utf8');
  const devSrc = fs.readFileSync(path.join(AD, '40-dev.js'), 'utf8');
  const mapSrc = fs.readFileSync(path.join(AD, '64-map.js'), 'utf8');
  const gatesSrc = fs.readFileSync(path.join(AD, '69-gates.js'), 'utf8');
  const mpSrc = fs.readFileSync(path.join(AD, '65-multiplayer.js'), 'utf8');
  const wantedSrc = fs.readFileSync(path.join(AD, '66-wanted.js'), 'utf8');
  const acctSrc = fs.readFileSync(path.join(AD, '60-account.js'), 'utf8');
  const npcSrc = fs.readFileSync(path.join(AD, '58-npc.js'), 'utf8');

  // --- F251: 67-globe.js & 40-dev.js ---
  const globeCoordsGuarded = /function sceneToLL[\s\S]{0,220}Number\.isFinite\(x\)[\s\S]{0,220}S\.W && S\.W\.coords/.test(globeSrc)
    && /function llToScene[\s\S]{0,220}Number\.isFinite\(lat\)[\s\S]{0,220}S\.W && S\.W\.coords/.test(globeSrc)
    && /function inBounds[\s\S]{0,120}S\.W && S\.W\.data/.test(globeSrc);
  check('F251', '67-globe coords & inBounds guards', globeCoordsGuarded, 'sceneToLL/llToScene/inBounds finite & S.W guards');

  const globeCamTapGuarded = /function placeCam[\s\S]{0,220}Math\.max\(1,\s*innerWidth/.test(globeSrc)
    && /function tap\([\s\S]{0,240}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(globeSrc)
    && /function draw\([\s\S]{0,180}!W \|\| !r/.test(globeSrc);
  check('F251', '67-globe placeCam/tap/draw guards', globeCamTapGuarded, 'zero viewport aspect & partial world guards');

  const devGuards = /function groundHit[\s\S]{0,320}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(devSrc)
    && /function rayPlane[\s\S]{0,320}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(devSrc)
    && /function pickBuilding[\s\S]{0,360}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(devSrc)
    && /function search\(q\)[\s\S]{0,160}typeof q !== 'string'/.test(devSrc)
    && /function flyTo\([\s\S]{0,180}Number\.isFinite\(x\)/.test(devSrc)
    && /get\(\)\s*\{[\s\S]{0,180}WLD && WLD\.G27/.test(devSrc);
  check('F251', '40-dev ray/search/flyTo/get guards', devGuards, 'zero rect, search(null), flyTo(NaN), YZDev.get()');

  // --- F252: 64-map.js & 69-gates.js ---
  const mapGuards = /function tileURL\([\s\S]{0,200}Number\.isFinite\(z\)/.test(mapSrc)
    && /function tile\(z, x, y\)[\s\S]{0,180}\(\(x % n\) \+ n\) % n/.test(mapSrc)
    && /if \(W && W\.home && W\.coords && W\.coords\.toScene\)[\s\S]{0,180}s && Number\.isFinite\(s\.x\)/.test(mapSrc);
  check('F252', '64-map tileURL/tile-wrap/home-null guards', mapGuards, 'antimeridian tile cache wrap & null toScene guard');

  const gatesCore = require(path.join(AD, '69-gates.js'));
  let gatesSymOk = false;
  try {
    gatesSymOk = gatesCore.find(Symbol('x')) === null && gatesCore.find({}) === null;
  } catch (e) { gatesSymOk = false; }
  const gatesRuntimeOk = /const GW = G\.W;[\s\S]{0,140}typeof GW\.toScene !== 'function'/.test(gatesSrc)
    && /typeof GW\.pending === 'function'/.test(gatesSrc)
    && /!it \|\| !Number\.isFinite\(it\.E\)/.test(gatesSrc);
  check('F252', '69-gates find(Symbol) & runtime GW guards', gatesSymOk && gatesRuntimeOk, `symOk=${gatesSymOk} runtimeOk=${gatesRuntimeOk}`);

  // --- F253: 65-multiplayer.js & 66-wanted.js ---
  const mpCore = require(path.join(AD, '65-multiplayer.js'));
  let mpSampleOk = false;
  try {
    const r1 = mpCore.sample([null, { t: NaN, E: NaN, N: NaN, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' }], 1);
    const r2 = mpCore.sample([
      { t: 1, E: 165000, N: 635000, y: 10, h: 0, m: 'walk', v: 0, w: 0, nm: '' },
      { t: NaN, E: NaN, N: NaN, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' },
    ], 2);
    const r3 = mpCore.shouldSend(123, { E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, 1);
    mpSampleOk = r1 === null && (r2 === null || (Number.isFinite(r2.E) && Number.isFinite(r2.N))) && r3 === true;
  } catch (e) { mpSampleOk = false; }
  const mpMineOk = /function mine\(world\)[\s\S]{0,680}Number\.isFinite\(pos\.y\)[\s\S]{0,220}Number\.isFinite\(world\.player\.speed\)/.test(mpSrc)
    && /function setLabel\(p, s\)[\s\S]{0,380}old\.material && old\.material\.map/.test(mpSrc);
  check('F253', '65-multiplayer corrupt sample/shouldSend/mine guards', mpSampleOk && mpMineOk, `sampleOk=${mpSampleOk} mineOk=${mpMineOk}`);

  const wantedCore = require(path.join(AD, '66-wanted.js'));
  let wantedOk = false;
  try {
    const w1 = {};
    wantedCore.add(w1, 100, 'hit');
    const w2 = { heat: NaN, t: NaN, since: NaN, lastOff: NaN, count: NaN, level: NaN };
    wantedCore.add(w2, 100, 'hit2');
    const w3 = { heat: 120, t: NaN, since: NaN, level: 2 };
    wantedCore.tick(w3, 5, true);
    wantedOk = Number.isFinite(w1.heat) && w1.heat === 100 && w1.level === 1
      && Number.isFinite(w2.heat) && w2.heat === 100 && Number.isFinite(w2.t) && Number.isFinite(w2.count)
      && Number.isFinite(w3.t) && Number.isFinite(w3.since) && Number.isFinite(w3.heat);
  } catch (e) { wantedOk = false; }
  check('F253', '66-wanted partial/NaN state normalization', wantedOk, `wantedOk=${wantedOk}`);

  // --- F254: 60-account.js & 58-npc.js ---
  const acctGuards = /function avatar\(\)[\s\S]{0,580}HEX\(out\[ck\]\)/.test(acctSrc)
    && /function call\([\s\S]{0,140}typeof fetch !== 'function'/.test(acctSrc)
    && /function render\([\s\S]{0,4600}const box = el\.querySelector\('\.ac-in'\); if \(box\)/.test(acctSrc)
    && /encodeURIComponent\(A\.active\)/.test(acctSrc);
  check('F254', '60-account avatar HEX/fetch/render/encode guards', acctGuards, 'sanitizes avatar colors/style/base & guards fetch/render/URL');

  const npcGuards = /const posOf = \(\) =>[\s\S]{0,240}Number\.isFinite\(p\.x\)/.test(npcSrc)
    && /typeof getComputedStyle === 'function'/.test(npcSrc)
    && /dispose\(world\)[\s\S]{0,380}typeof document !== 'undefined'/.test(npcSrc);
  check('F254', '58-npc posOf/getComputedStyle/dispose guards', npcGuards, 'finite player pos & headless document/getComputedStyle guards');

  // --- LIVE BROWSER CHECK ---
  const { chromium } = findPW();
  const { srv, port } = await startServer(WORLD);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });

  try {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('w27.acct', JSON.stringify({
          guest: { skin: 'javascript:alert(1)', base: 'invalid', style: 'evil', height: 'NaN' }
        }));
      } catch (e) { /* */ }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs), { timeout: 25000 });
    await page.waitForTimeout(800);

    const live = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1 };
      // 1. Live YZWanted partial state test
      try {
        const w = { heat: NaN, t: NaN, since: NaN, lastOff: NaN, count: NaN, level: NaN };
        window.YZWanted.core.add(w, 100, 'live');
        out.wantedLiveOk = Number.isFinite(w.heat) && w.heat === 100 && w.level === 1;
      } catch (e) { out.wantedLiveOk = false; out.wantedErr = String(e); }

      // 2. Live YZMap bad input test
      try {
        const s1 = window.YZMap.sceneToLL(NaN, NaN);
        const s2 = window.YZMap.pxToLL(NaN, NaN);
        window.YZMap.choose(null);
        out.mapLiveOk = s1 === null && s2 && Number.isFinite(s2.lat) && Number.isFinite(s2.lon);
      } catch (e) { out.mapLiveOk = false; out.mapErr = String(e); }

      // 3. Live YZAcct corrupt localStorage avatar test (via opening panel -> rendered input color)
      try {
        const btn = document.getElementById('yzAcct');
        if (btn) btn.click();
        const skinIn = document.querySelector('#yzAcctP input[data-k="skin"]');
        const hBold = document.querySelector('#yzAcctP .ac-h b');
        // Check if corrupted style/base were sanitized by reading active segment button
        const styleOn = document.querySelector('#yzAcctP button[data-k="style"].on');
        const baseOn = document.querySelector('#yzAcctP button[data-k="base"].on');
        out.acctLiveOk = !!(skinIn && /^#[0-9a-fA-F]{6}$/.test(skinIn.value) && hBold && !/NaN/.test(hBold.textContent) && styleOn && baseOn);
        if (window.YZAcct && YZAcct.close) YZAcct.close();
      } catch (e) { out.acctLiveOk = false; out.acctErr = String(e); }

      return out;
    });

    check('BROWSER_live', 'YZWanted partial state live', live.wantedLiveOk, JSON.stringify(live));
    check('BROWSER_live', 'YZAcct corrupt localStorage avatar live', live.acctLiveOk, `acctLiveOk=${live.acctLiveOk}`);
    check('BROWSER_live', 'YZMap bad input + 0 faults/errs', live.mapLiveOk && live.faults === 0 && errs.length === 0, `mapOk=${live.mapLiveOk} faults=${live.faults} errs=${errs.length}`);

    if (MODE === 'after') {
      if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh54_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
  } finally {
    await browser.close();
    srv.close();
  }

  const pass = results.filter(r => r.ok).length;
  const findings = results.filter(r => !r.ok).length;
  fs.writeFileSync(OUT, JSON.stringify({ mode: MODE, pass, findings, errs, results }, null, 2));
  console.log(`\nDEEP_HUNT_R54 (${MODE}): PASS=${pass} FINDINGS=${findings} ERRS=${errs.length}`);
  process.exit(findings > 0 || errs.length > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
