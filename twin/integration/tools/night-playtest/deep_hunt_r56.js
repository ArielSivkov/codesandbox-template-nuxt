/**
 * deep_hunt_r56.js — Round 56 Deep Hunt (F259–F262)
 * Covers 4 clusters across 9 live adapters + live Playwright browser checks:
 *   F259: adapters/00-pres.js & adapters/63-hud-clean.js
 *   F260: adapters/80-spacex-a27-world-orchestrator.js & adapters/76-mission-control-hud.js
 *   F261: adapters/77-floating-origin-lod.js & adapters/78-eoir-lidar-gimbal.js
 *   F262: adapters/71-starlink-leo-shell.js, adapters/72-rf-link-budget.js & adapters/73-gnss-leo-ekf.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const TWIN = path.resolve(__dirname, '../../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const AD = path.join(WORLD, 'adapters');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R56_RESULTS.json');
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
      const fp = path.join(rootDir, rel);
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
  const presSrc = fs.readFileSync(path.join(AD, '00-pres.js'), 'utf8');
  const hudSrc = fs.readFileSync(path.join(AD, '63-hud-clean.js'), 'utf8');
  const orchSrc = fs.readFileSync(path.join(AD, '80-spacex-a27-world-orchestrator.js'), 'utf8');
  const mcHud = require(path.join(AD, '76-mission-control-hud.js'));
  const foLod = require(path.join(AD, '77-floating-origin-lod.js'));
  const eoir = require(path.join(AD, '78-eoir-lidar-gimbal.js'));
  const leo = require(path.join(AD, '71-starlink-leo-shell.js'));
  const rf = require(path.join(AD, '72-rf-link-budget.js'));
  const ekf = require(path.join(AD, '73-gnss-leo-ekf.js'));

  // --- F259: 00-pres.js & 63-hud-clean.js ---
  const presOk = /typeof location === 'undefined'/.test(presSrc)
    && /try\s*\{\s*history\.replaceState/.test(presSrc)
    && /dev\.parentNode === game\.parentNode/.test(presSrc);
  check('F259', '00-pres headless/replaceState/insertBefore guards', presOk, 'guards iframe replaceState & cross-parent insertBefore');

  const hudOk = /typeof location === 'undefined'/.test(hudSrc)
    && /!document\.getElementById\('yzHudCleanCss'\)/.test(hudSrc)
    && /bm && bm\.parentNode === top \? bm : null/.test(hudSrc)
    && /removeEventListener\('keydown',\s*onKey/.test(hudSrc)
    && /removeEventListener\('pointerdown',\s*onDown/.test(hudSrc);
  check('F259', '63-hud-clean dedup-css/insertBefore/listener-cleanup guards', hudOk, 'prevents NotFoundError & removes keydown/pointerdown on pagehide');

  // --- F260: 80-spacex-a27-world-orchestrator.js & 76-mission-control-hud.js ---
  const orch = require(path.join(AD, '80-spacex-a27-world-orchestrator.js'));
  const orchOk = /opticsRes\.gsdEoMmPx/.test(orchSrc)
    && /evaluatePadState\('ktowers_helipad'/.test(orchSrc)
    && /S\.unsubMode/.test(orchSrc)
    && /!document\.getElementById\('yzw-spacex-a27-narrow'\)/.test(orchSrc);
  check('F260', '80-spacex live opticsRes.gsdEoMmPx, padKey, unsubMode & css dedup', orchOk, 'fixes real field mismatch eoGsdCrossMm->gsdEoMmPx & unsubscribes mode');

  let mcOk = false;
  try {
    const badSlice = { buffer: new ArrayBuffer(4), byteOffset: -2, byteLength: 8 };
    const cBad = mcHud.computeCrc32(badSlice);
    let drewNaN = false;
    const fakeCtx = {
      clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
      save() {}, restore() {}, arc() {}, clip() {}, translate() {}, rotate() {},
    };
    const fakeCv = { width: Infinity, height: 100, getContext: () => fakeCtx };
    mcHud.renderVectorHudCanvas(fakeCv, { rollRad: 0, horizonOffsetNorm: 0 }, { wfSnrDb: new Float32Array(60), getWfHead: () => NaN });
    const fakeCv2 = { width: 200, height: 100, getContext: () => ({ ...fakeCtx, fillRect: (x, y, w, h) => { if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) drewNaN = true; } }) };
    mcHud.renderVectorHudCanvas(fakeCv2, { rollRad: 0, horizonOffsetNorm: 0 }, { wfSnrDb: new Float32Array(60), getWfHead: () => -5 });
    mcOk = cBad === 0 && !drewNaN;
  } catch (e) { mcOk = false; }
  check('F260', '76-mission-control-hud computeCrc32 bounds & canvas Inf/neg-head', mcOk, `mcOk=${mcOk}`);

  // --- F261: 77-floating-origin-lod.js & 78-eoir-lidar-gimbal.js ---
  let foOk = false;
  try {
    const sp = foLod.splitVec3Double([1, 2, 3], null, null);
    const dp = foLod.computeDepthBufferPrecision(10, 0.005, 1e300, 24, 1e20);
    foOk = !!(sp && sp.hi && sp.lo && Number.isFinite(dp.logNdcValue) && Number.isFinite(dp.precisionGainFactor) && Number.isFinite(dp.logMinDeltaM));
  } catch (e) { foOk = false; }
  check('F261', '77-floating-origin-lod null outHi/outLo & zFar*logC overflow', foOk, `foOk=${foOk}`);

  let eoirOk = false;
  try {
    const opt = eoir.computeGimbalOpticsAndGsd(1e308, 25, 3, 18.5);
    let drewTiny = false;
    const tinyCv = { width: 10, height: 10, getContext: () => ({ clearRect() { drewTiny = true; }, fillRect() { drewTiny = true; } }) };
    eoir.renderEoirLidarPipCanvas(tinyCv, null, null, null);
    const eoirSrc = fs.readFileSync(path.join(AD, '78-eoir-lidar-gimbal.js'), 'utf8');
    eoirOk = Number.isFinite(opt.slantRangeM) && Number.isFinite(opt.gsdEoMmPx) && !drewTiny
      && /pointCloudInst\.count = limit/.test(eoirSrc);
  } catch (e) { eoirOk = false; }
  check('F261', '78-eoir-lidar-gimbal huge alt, tiny PiP canvas & pointCloudInst.count', eoirOk, `eoirOk=${eoirOk}`);

  // --- F262: 71-starlink-leo-shell.js, 72-rf-link-budget.js, 73-gnss-leo-ekf.js ---
  let spxOk = false;
  try {
    const fspl = rf.computeFsplDb(1e308, 1e308);
    const atmo = rf.computeAtmosphericLossDb(30, 1e308, 0);
    const leoSrc = fs.readFileSync(path.join(AD, '71-starlink-leo-shell.js'), 'utf8');
    const rfSrc = fs.readFileSync(path.join(AD, '72-rf-link-budget.js'), 'utf8');
    const ekfSrc = fs.readFileSync(path.join(AD, '73-gnss-leo-ekf.js'), 'utf8');
    spxOk = Number.isFinite(fspl) && Number.isFinite(atmo.rainLossDb) && Number.isFinite(atmo.totalAtmoLossDb)
      && /typeof scene\.add === 'function'/.test(leoSrc)
      && /typeof scene\.add === 'function'/.test(rfSrc)
      && /function pushPoint\(trail, pt\)[\s\S]{0,140}Number\.isFinite\(pt\.x\)/.test(ekfSrc);
  } catch (e) { spxOk = false; }
  check('F262', '71/72/73 FSPL/rain Infinity cap, scene.add guard & EKF pushPoint NaN', spxOk, `spxOk=${spxOk}`);

  // --- LIVE BROWSER CHECK ---
  const { chromium } = findPW();
  const { srv, port } = await startServer(WORLD);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push(m.text()); });

  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs), { timeout: 25000 });
    await page.waitForTimeout(800);

    const live = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1 };
      // 1. Live 80-spacex snapshot: zoomFactor=2.0 -> gsdEoMmPx = 5.15..5.16 mm/px (NOT hardcoded fallback 3.44!)
      try {
        const snap = window.TwinSpacexA27Orchestrator && TwinSpacexA27Orchestrator.computeLiveSnapshot(1.0);
        out.snap = snap;
        out.orchLiveOk = !!(snap && Number.isFinite(snap.eoirGsdMmPx) && snap.eoirGsdMmPx > 4.5 && snap.eoirGsdMmPx < 6.0 && snap.gfoldPadTarget === 'ktowers_helipad');
      } catch (e) { out.orchLiveOk = false; out.orchErr = String(e); }

      // 2. Live 77-floating-origin-lod & 72-rf-link-budget overflow checks
      try {
        const dp = window.TwinFloatingOriginLod.computeDepthBufferPrecision(10, 0.005, 1e300, 24, 1e20);
        const fspl = window.TwinRfLinkBudget.computeFsplDb(1e308, 1e308);
        out.spxLiveOk = Number.isFinite(dp.logNdcValue) && Number.isFinite(dp.precisionGainFactor) && Number.isFinite(fspl);
      } catch (e) { out.spxLiveOk = false; out.spxErr = String(e); }

      // 3. Live 63-hud-clean #yzMore toggle + Escape clean
      try {
        const b = document.getElementById('yzMoreB'), m = document.getElementById('yzMore');
        if (b && m) {
          b.click();
          const opened = m.classList.contains('open');
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
          const closed = !m.classList.contains('open');
          out.hudLiveOk = opened && closed;
        } else { out.hudLiveOk = false; }
      } catch (e) { out.hudLiveOk = false; }

      return out;
    });

    check('BROWSER_live', '80-spacex live eoirGsdMmPx (real optics, not 3.44 fallback) & pad', live.orchLiveOk, `gsd=${live.snap && live.snap.eoirGsdMmPx} pad=${live.snap && live.snap.gfoldPadTarget}`);
    check('BROWSER_live', '77-lod & 72-rf live finite overflow guards', live.spxLiveOk, `spxLiveOk=${live.spxLiveOk}`);
    check('BROWSER_live', '63-hud-clean toggle + 0 faults/errs', live.hudLiveOk && live.faults === 0 && errs.length === 0, `hud=${live.hudLiveOk} faults=${live.faults} errs=${errs.length}`);

    if (MODE === 'after') {
      if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh56_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
  } finally {
    await browser.close();
    srv.close();
  }

  const pass = results.filter(r => r.ok).length;
  const findings = results.filter(r => !r.ok).length;
  fs.writeFileSync(OUT, JSON.stringify({ mode: MODE, pass, findings, errs, results }, null, 2));
  console.log(`\nDEEP_HUNT_R56 (${MODE}): PASS=${pass} FINDINGS=${findings} ERRS=${errs.length}`);
  process.exit(findings > 0 || errs.length > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
