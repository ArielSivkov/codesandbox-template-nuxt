/**
 * deep_hunt_r59.js — Round 59 Deep Hunt (F271–F274)
 * Covers 4 clusters across 4 live adapters + live Playwright browser verification:
 *   F271: adapters/14-drawcall-coalescer-120gate.js (matrixWorld.clone & totalVerts OOM cap, scene.getObjectByName/add guards, idempotent handle.dispose)
 *   F272: adapters/05-safety.js (headless YZW/addEventListener/document/MutationObserver guards, W.floorAt/H finiteness, S.fuel NaN recovery)
 *   F273: adapters/56-assets.js (headless guards, restore S.hidden on double init, gltf.scene null & non-finite Box3 guard)
 *   F274: adapters/62-beautyday.js (headless guards, nz.getContext('2d')===null crash in atlas, gen-gated env/eachTile callbacks, S.root parent detach)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const TWIN = path.resolve(__dirname, '../../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const AD = path.join(WORLD, 'adapters');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R59_RESULTS.json');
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
  const dc = require(path.join(AD, '14-drawcall-coalescer-120gate.js'));
  const dcSrc = fs.readFileSync(path.join(AD, '14-drawcall-coalescer-120gate.js'), 'utf8');
  const safSrc = fs.readFileSync(path.join(AD, '05-safety.js'), 'utf8');
  const astSrc = fs.readFileSync(path.join(AD, '56-assets.js'), 'utf8');
  const bdSrc = fs.readFileSync(path.join(AD, '62-beautyday.js'), 'utf8');

  // --- F271: 14-drawcall-coalescer-120gate.js ---
  let f271a = false;
  try {
    // Mesh without matrixWorld.clone should be skipped safely, not throw
    const badM = { geometry: { attributes: { position: { count: 3 } } }, updateMatrixWorld() {}, matrixWorld: null };
    const rNull = dc.mergeStaticMeshBucket({}, [badM, badM], {}, false);
    // Scene without getObjectByName / add should not crash
    const fakeScene = { traverse() {}, children: [] };
    const rScene = dc.coalesceIntegrationScene({ Group: function () { this.children = []; } }, fakeScene);
    if (rScene && typeof rScene.dispose === 'function') { rScene.dispose(); rScene.dispose(); }
    f271a = rNull === null && rScene && rScene.batchesCreated === 0;
  } catch (e) { f271a = false; }
  check('F271', '14-drawcall-coalescer missing matrixWorld.clone & scene.getObjectByName/add guards', f271a, `f271a=${f271a}`);

  const f271b = /500000/.test(dcSrc) && /disposed\s*=\s*false/.test(dcSrc);
  check('F271', '14-drawcall-coalescer totalVerts<=500000 OOM cap & idempotent dispose', f271b, `f271b=${f271b}`);

  // --- F272: 05-safety.js ---
  const f272a = /typeof YZW !== 'undefined'/.test(safSrc)
    && /typeof addEventListener === 'function'/.test(safSrc)
    && /typeof document !== 'undefined'/.test(safSrc)
    && /typeof MutationObserver === 'function'/.test(safSrc);
  check('F272', '05-safety headless guards (YZW/addEventListener/document/MutationObserver)', f272a, `f272a=${f272a}`);

  const f272b = /Number\.isFinite\(S\.fuel\)/.test(safSrc)
    && /typeof W\.floorAt === 'function'/.test(safSrc)
    && /typeof world\.data\.buildingById === 'function'/.test(safSrc);
  check('F272', '05-safety S.fuel NaN recovery & W.floorAt/buildingById guards', f272b, `f272b=${f272b}`);

  // --- F273: 56-assets.js ---
  const f273a = /typeof YZW !== 'undefined'/.test(astSrc)
    && /typeof window !== 'undefined'/.test(astSrc)
    && /this\.dispose\(\)/.test(astSrc.slice(astSrc.indexOf('async init'), astSrc.indexOf('dispose() {')));
  check('F273', '56-assets headless guards & restore S.hidden via dispose() on double init', f273a, `f273a=${f273a}`);

  const f273b = /if\s*\(!gltf \|\| !gltf\.scene\)/.test(astSrc)
    && /Number\.isFinite\(box\.min\.y\)/.test(astSrc);
  check('F273', '56-assets null gltf.scene & non-finite Box3 guards', f273b, `f273b=${f273b}`);

  // --- F274: 62-beautyday.js ---
  const f274a = /typeof location !== 'undefined'/.test(bdSrc)
    && /typeof window !== 'undefined'/.test(bdSrc)
    && /typeof YZW !== 'undefined'/.test(bdSrc)
    && /const q = nz\.getContext && nz\.getContext\('2d'\);\s*if\s*\(q\)/.test(bdSrc);
  check('F274', '62-beautyday headless guards & atlas noise ctx null guard', f274a, `f274a=${f274a}`);

  const bdDisp = bdSrc.slice(bdSrc.indexOf('dispose() {'));
  const f274b = /if\s*\(g === S\.gen\)\s*treeLift/.test(bdSrc)
    && /if\s*\(g !== S\.gen\)\s*return/.test(bdSrc)
    && /S\.root\.parent\.remove\(S\.root\)/.test(bdDisp);
  check('F274', '62-beautyday gen-gated env/eachTile callbacks & S.root parent detach', f274b, `f274b=${f274b}`);

  // --- LIVE BROWSER CHECKS ---
  const { srv, port } = await startServer(WORLD);
  const { chromium } = findPW();
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] });
  const errs = [];
  try {
    const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });

    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && window.YZW.ready && window.YZW.world && window.YZW.world.G27 && window.YZW.world.G27.S, { timeout: 30000 });
    await page.waitForTimeout(800);

    await page.evaluate(() => { window.YZW.world.G27.S.fuel = NaN; });
    await page.waitForTimeout(400);
    const live = await page.evaluate(() => {
      const S = window.YZW.world.G27.S;
      const fuelRecovered = Number.isFinite(S.fuel) && S.fuel > 0;
      let dcOk = false;
      try {
        dcOk = !!(window.YZW_DrawCallCoalescer && window.YZW_DrawCallCoalescer.coalesceIntegrationScene({ Group: function () { this.children = []; } }, { traverse() {}, children: [] }));
      } catch (_) { dcOk = false; }
      return {
        fuelRecovered,
        fuelVal: S.fuel,
        dcOk,
        faults: (window.YZW && window.YZW.faults) ? window.YZW.faults.length : -1,
      };
    });

    check('BROWSER', 'live 05-safety recovers S.fuel=NaN & 14-coalescer partial scene guard', live.fuelRecovered && live.dcOk,
      `fuelRecovered=${live.fuelRecovered}(${live.fuelVal}) dcOk=${live.dcOk}`);
    check('BROWSER', 'live world 0 faults & 0 console/page errors', live.faults === 0 && errs.length === 0,
      `faults=${live.faults} errs=${errs.length}`);

    if (MODE === 'after') {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh59_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
  } finally {
    await browser.close();
    srv.close();
  }

  const passed = results.filter(r => r.ok).length;
  const findings = results.filter(r => !r.ok).length;
  fs.writeFileSync(OUT, JSON.stringify({ mode: MODE, passed, findings, errs, results }, null, 2));
  console.log(`\nSUMMARY [${MODE}]: PASS=${passed}/${results.length}, FINDINGS=${findings}, ERRS=${errs.length}`);
  if (MODE === 'after' && (findings > 0 || errs.length > 0)) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
