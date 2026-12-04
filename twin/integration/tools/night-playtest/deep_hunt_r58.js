/**
 * deep_hunt_r58.js — Round 58 Deep Hunt (F267–F270)
 * Covers 4 clusters across 6 live adapters + live Playwright browser verification:
 *   F267: adapters/12-phys2-core-fixes.js (simulateFreeFall/simulateVehicleBraking DoS/NaN/null, moveFoot jumpHeightM<0, computeFootHorizontalVelocity Inf)
 *   F268: adapters/18-carmel-judea-terrain-skirts.js (batterTan=1e200 -> nz=NaN & positions=Inf, idwPower=1000, cols*rows DoS, densify total node cap)
 *   F269: adapters/19-ashdod-gis-layer13-heights.js (groundDtmAslM=0 falsy bug -> 12.5, string uniqId -> NaN blockerId, buildSpatialHash null, ingest/insolation DoS cap, S.world dispose)
 *   F270: adapters/05-mapi-itm-and-dem-bridge-v2.js (per-world WeakMap + dispose() no-arg + 1e308 guard),
 *         adapters/34-negev-desert-biome.js (wadiPolylineItm DoS cap & 1e308 overflow -> NaN),
 *         adapters/02-security-and-unhang-fixes.js (isLocalTargetUrl invalid pageLoc.href fallback & formatBuildingPopupSafe extreme fl/fh caps)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const TWIN = path.resolve(__dirname, '../../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const AD = path.join(WORLD, 'adapters');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R58_RESULTS.json');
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
  const phys2 = require(path.join(AD, '12-phys2-core-fixes.js'));
  const skirts = require(path.join(AD, '18-carmel-judea-terrain-skirts.js'));
  const gis = require(path.join(AD, '19-ashdod-gis-layer13-heights.js'));
  const dtm = require(path.join(AD, '05-mapi-itm-and-dem-bridge-v2.js'));
  const negev = require(path.join(AD, '34-negev-desert-biome.js'));
  const sec = require(path.join(AD, '02-security-and-unhang-fixes.js'));
  const gisSrc = fs.readFileSync(path.join(AD, '19-ashdod-gis-layer13-heights.js'), 'utf8');
  const dtmSrc = fs.readFileSync(path.join(AD, '05-mapi-itm-and-dem-bridge-v2.js'), 'utf8');
  const negevSrc = fs.readFileSync(path.join(AD, '34-negev-desert-biome.js'), 'utf8');

  // --- F267: 12-phys2-core-fixes.js ---
  let f267a = false;
  try {
    const ff0 = phys2.simulateFreeFall(-10, 0, 0);
    const ffBig = phys2.simulateFreeFall(30, 9.81, 1e6);
    const brNull = phys2.simulateVehicleBraking(null);
    const brEmpty = phys2.simulateVehicleBraking({ fps: 0, frameDts: [] });
    f267a = Number.isFinite(ff0.theoreticalTimeS) && Number.isFinite(ff0.finalY) && ffBig.steps <= 20000
      && Number.isFinite(brNull.stoppingDistanceM) && Number.isFinite(brEmpty.elapsedWallS);
  } catch (e) { f267a = false; }
  check('F267', '12-phys2 simulateFreeFall & simulateVehicleBraking null/zero/DoS guards', f267a, `f267a=${f267a}`);

  let f267b = false;
  try {
    const velInf = phys2.computeFootHorizontalVelocity({ forward: Infinity, strafe: 1 }, { yaw: 0 }, 5.4);
    const stJump = phys2.moveFoot({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, { jump: true }, 0.016, { jumpHeightM: -5 });
    f267b = Number.isFinite(velInf.vx) && Number.isFinite(velInf.vz) && Number.isFinite(stJump.vy) && Number.isFinite(stJump.y);
  } catch (e) { f267b = false; }
  check('F267', '12-phys2 computeFootHorizontalVelocity(Inf) & moveFoot(jumpHeightM<0)', f267b, `f267b=${f267b}`);

  // --- F268: 18-carmel-judea-terrain-skirts.js ---
  let f268a = false;
  try {
    const sk = skirts.buildFoundationSkirt({
      buildingId: 'b1',
      footprintItm: [[199585, 745485], [199615, 745485], [199615, 745510], [199585, 745510]],
      buildingHeightM: 12,
      sampleTerrain: () => 100,
      options: { batterTan: 1e200, bedrockEmbedDepthM: 1e200 },
    });
    f268a = Array.from(sk.mesh.normals).every(Number.isFinite) && Array.from(sk.mesh.positions).every(Number.isFinite);
  } catch (e) { f268a = false; }
  check('F268', '18-carmel-judea batterTan=1e200 & bedrockEmbedDepthM=1e200 finite normals/positions', f268a, `f268a=${f268a}`);

  let f268b = false;
  try {
    const samp = skirts.createTerrainSampler({
      controlPoints: [{ e: 100, n: 100, z: 50 }, { e: 200, n: 200, z: 70 }],
      idwPower: 1000,
    });
    const zVal = samp(150, 150);
    // Test huge ring DoS cap
    const ring = [];
    for (let i = 0; i < 12000; i++) {
      const a = (i / 12000) * Math.PI * 2;
      ring.push([199600 + Math.cos(a) * 100, 745500 + Math.sin(a) * 100]);
    }
    const dens = skirts.densifyPerimeter(ring, 0.25);
    f268b = Number.isFinite(zVal) && zVal > 50 && zVal < 70 && dens.length <= 10000;
  } catch (e) { f268b = false; }
  check('F268', '18-carmel-judea idwPower cap & densifyPerimeter total node cap (<=10000)', f268b, `f268b=${f268b}`);

  // --- F269: 19-ashdod-gis-layer13-heights.js ---
  let f269a = false;
  try {
    // Sea-level building (groundDtmAslM === 0) must preserve 0, not fallback to 12.5!
    const customRec = [166999, 635999, 10.0, 3, 200, 'str_blocker_1', 2, 0.55, 0.0];
    gis.ingestCityRecords([customRec]);
    const hit = gis.queryNearest(166999, 635999, 5.0);
    const ins = gis.computeWinterSolsticeInsolation(166999, 636010, 2.0, [
      [166999, 635995, 40.0, 12, 400, 'str_blocker_1', 2, 0.55, 0.0],
    ]);
    const noNaNIds = ins.dominantBlockerIds.every(id => typeof id === 'string' || Number.isFinite(id));
    f269a = !!(hit && hit.groundDtmAslM === 0 && hit.roofAslM === 10 && noNaNIds);
  } catch (e) { f269a = false; }
  check('F269', '19-ashdod-gis preserves sea-level groundDtmAslM=0 & string dominantBlockerIds', f269a, `f269a=${f269a}`);

  const f269b = /S\.world\s*=/.test(gisSrc)
    && /typeof world\.scene\.add\s*[!=]==\s*'function'/.test(gisSrc)
    && /50000|20000/.test(gisSrc);
  check('F269', '19-ashdod-gis S.world dispose, scene.add guard & DoS caps', f269b, `f269b=${f269b}`);

  // --- F270: 05-mapi-dtm-v2, 34-negev-desert-biome, 02-security-and-unhang-fixes ---
  let f270a = false;
  try {
    const wA = { sampleBareEarthDtm: () => 1 };
    const wB = { sampleBareEarthDtm: () => 2 };
    dtm.ADAPTER_SPEC.init(wA);
    dtm.ADAPTER_SPEC.init(wB);
    dtm.ADAPTER_SPEC.dispose(wB);
    dtm.ADAPTER_SPEC.dispose();
    const zExt = dtm.sampleAshdodBareEarthDtm(1e308, -1e308);
    f270a = wB.sampleBareEarthDtm() === 2 && Number.isFinite(zExt) && /WeakMap|lastWorld/.test(dtmSrc);
  } catch (e) { f270a = false; }
  check('F270', '05-mapi-dtm-v2 multi-world restore, no-arg dispose & 1e308 finite guard', f270a, `f270a=${f270a}`);

  let f270b = false;
  try {
    const fl = negev.generateWadiFloraPlacements({
      tileE_km: 180, tileN_km: 572, maxInstances: 10,
      wadiPolylineItm: [[1e308, 1e308], [-1e308, -1e308]],
    });
    const capPresent = /2000|slice\(0,\s*2000\)/.test(negevSrc);
    const localUrlOk = sec.isLocalTargetUrl('http://localhost:8790', { hostname: 'localhost', href: 'invalid-href' });
    const pop = sec.formatBuildingPopupSafe({ f: 'מגדל', fl: 1e308, fh: 1e308 });
    f270b = Array.isArray(fl) && fl.every(p => Number.isFinite(p.wadiDistanceM))
      && capPresent && localUrlOk === true && !/1e\+308/.test(pop);
  } catch (e) { f270b = false; }
  check('F270', '34-negev wadiPolyline cap/1e308 & 02-security invalid href + extreme fl/fh cap', f270b, `f270b=${f270b}`);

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
    await page.waitForFunction(() => window.YZW && window.YZW.ready && window.YZW.world && window.ESHPhys2CoreFixes && window.YZW_SecUnhang, { timeout: 30000 });
    await page.waitForTimeout(800);

    const live = await page.evaluate(() => {
      const p2 = window.ESHPhys2CoreFixes;
      const vInf = p2.computeFootHorizontalVelocity({ forward: Infinity }, { yaw: 0 }, 5.4);
      const ff0 = p2.simulateFreeFall(-5, 0, 0);
      const sk = window.TwinCarmelJudeaSkirts && window.TwinCarmelJudeaSkirts.buildFoundationSkirt({
        buildingId: 'live_b1',
        footprintItm: [[199585, 745485], [199615, 745485], [199615, 745510], [199585, 745510]],
        buildingHeightM: 12,
        sampleTerrain: () => 100,
        options: { batterTan: 1e308, bedrockEmbedDepthM: 1e308 },
      });
      const pop = window.YZW_SecUnhang.formatBuildingPopupSafe({ f: 'בניין', fl: 1e308, fh: 1e308 });
      return {
        p2Ok: Number.isFinite(vInf.vx) && Number.isFinite(ff0.theoreticalTimeS),
        skOk: !!(sk && Array.from(sk.mesh.normals).every(Number.isFinite) && Array.from(sk.mesh.positions).every(Number.isFinite)),
        secOk: !/1e\+308/.test(pop),
        faults: (window.YZW && window.YZW.faults) ? window.YZW.faults.length : -1,
      };
    });

    check('BROWSER', 'live 12-phys2, 18-skirts & 02-security finite & capped in browser', live.p2Ok && live.skOk && live.secOk,
      `p2Ok=${live.p2Ok} skOk=${live.skOk} secOk=${live.secOk}`);
    check('BROWSER', 'live world 0 faults & 0 console/page errors', live.faults === 0 && errs.length === 0,
      `faults=${live.faults} errs=${errs.length}`);

    if (MODE === 'after') {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh58_world_after.jpg'), type: 'jpeg', quality: 75 });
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
