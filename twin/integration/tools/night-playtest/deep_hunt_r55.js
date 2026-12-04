/**
 * deep_hunt_r55.js — Round 55 Deep Hunt (F255–F258)
 * Covers 4 clusters across lab adapters, sea LOD governor, and maritime core (synced 3x) + live Playwright checks:
 *   F255: adapters/lab/59-agents.js & adapters/lab/60-kav.js
 *   F256: adapters/lab/93-chess-station.js & adapters/lab/70-lighthouse.js
 *   F257: adapters/15-sea-lod-governor.js
 *   F258: maritime/maritime.js & maritime/src/{ais,traffic}.js (synced 3x across maritime/ + integration/ + preview/)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');

const TWIN = path.resolve(__dirname, '../../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const AD = path.join(WORLD, 'adapters');
const LAB = path.join(AD, 'lab');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R55_RESULTS.json');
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
  const agentsSrc = fs.readFileSync(path.join(LAB, '59-agents.js'), 'utf8');
  const kavSrc = fs.readFileSync(path.join(LAB, '60-kav.js'), 'utf8');
  const chessSrc = fs.readFileSync(path.join(LAB, '93-chess-station.js'), 'utf8');
  const lightSrc = fs.readFileSync(path.join(LAB, '70-lighthouse.js'), 'utf8');
  const seaLodSrc = fs.readFileSync(path.join(AD, '15-sea-lod-governor.js'), 'utf8');
  const marSrc = fs.readFileSync(path.join(TWIN, 'maritime', 'maritime.js'), 'utf8');
  const aisSrc = fs.readFileSync(path.join(TWIN, 'maritime', 'src', 'ais.js'), 'utf8');
  const trSrc = fs.readFileSync(path.join(TWIN, 'maritime', 'src', 'traffic.js'), 'utf8');

  // --- F255: 59-agents.js & 60-kav.js ---
  const agentsOk = /function posAt\([\s\S]{0,180}Array\.isArray\(track\)[\s\S]{0,120}Number\.isFinite\(tick\)/.test(agentsSrc)
    && !/Math\.max\(1,\s*\.\.\.run\.agents_tracks\.map/.test(agentsSrc)
    && /if\s*\(\s*!run\s*\|\|\s*typeof run\s*!==\s*'object'\s*\)/.test(agentsSrc)
    && /cam\s*&&\s*cam\.position\s*&&\s*Number\.isFinite\(cam\.position\.y\)/.test(agentsSrc)
    && /if\s*\(\s*!s\s*\|\|\s*!Number\.isFinite\(s\.x\)/.test(agentsSrc)
    && /render\(el\)\s*\{\s*if\s*\(\s*!el\s*\)\s*return/.test(agentsSrc);
  check('F255', '59-agents posAt/max-spread/cam-NaN/toScene/hud guards', agentsOk, 'no spread stack overflow, finite cam/toScene, null run/el guards');

  const kavOk = /typeof fetch !== 'function'/.test(kavSrc)
    && /if\s*\(\s*!r\.ok\s*\)\s*return/.test(kavSrc)
    && /Math\.min\(kids\.length,\s*200\)/.test(kavSrc)
    && /cam\s*&&\s*cam\.position\s*&&\s*Number\.isFinite\(cam\.position\.y\)/.test(kavSrc)
    && /if\s*\(\s*!s\s*\|\|\s*!Number\.isFinite\(s\.x\)/.test(kavSrc)
    && /render\(el\)\s*\{\s*if\s*\(\s*!el\s*\)\s*return/.test(kavSrc);
  check('F255', '60-kav fetch/r.ok/kids-cap/cam-NaN/toScene/hud guards', kavOk, 'caps kids<=200 against GPU DoS & guards fetch/cam/toScene/el');

  // --- F256: 93-chess-station.js & 70-lighthouse.js ---
  const chessOk = /let\s+[\s\S]{0,180}\bgen\s*=\s*0/.test(chessSrc)
    && /const myGen = gen/.test(chessSrc)
    && /if\s*\(\s*myGen !== gen\s*\)\s*return/.test(chessSrc)
    && /function teardown\(\)\s*\{\s*gen\+\+/.test(chessSrc)
    && /Number\.isFinite\(p\.f\)\s*&&\s*Number\.isFinite\(p\.r\)/.test(chessSrc)
    && /typeof getComputedStyle === 'function'/.test(chessSrc)
    && /if\s*\(\s*!world\s*\|\|\s*!world\.G27\s*\|\|\s*!world\.G27\.S\s*\|\|\s*!world\.camera/.test(chessSrc);
  check('F256', '93-chess-station async gen race/setPieces/getComputedStyle/world guards', chessOk, 'prevents zombie UI after dispose & guards world/NaN');

  const lightOk = /typeof document === 'undefined'/.test(lightSrc)
    && /if\s*\(\s*!world\s*\|\|\s*!world\.scene\s*\|\|\s*typeof THREE === 'undefined'\s*\)\s*return/.test(lightSrc)
    && /typeof YZW === 'undefined'/.test(lightSrc);
  check('F256', '70-lighthouse headless document/world/THREE/YZW guards', lightOk, 'headless safe checker() & init(null) guard');

  // --- F257: 15-sea-lod-governor.js ---
  const seaLod = require(path.join(AD, '15-sea-lod-governor.js'));
  let seaLodRuntimeOk = false;
  try {
    const rHuge = seaLod.buildSingleRingGeometry({ cells: 4, halfExtentM: 1e308 }, { x: 0, z: 0 });
    const bsOdd = seaLod.computeBoundingSphereSafe(new Float32Array([0, 0, 0, 10, 0, 0, 99]));
    const wMock = { qualityTier: 'toString', nonSeaTriangles: NaN, nonSeaDrawCalls: NaN };
    const gov = seaLod.attachGovernorToWorld(wMock);
    const rep = gov.setTier('__proto__');
    seaLodRuntimeOk = !rHuge.boundingSphere.hasNaN && Number.isFinite(rHuge.cellSizeM)
      && bsOdd.hasNaN === false && bsOdd.radius === 5
      && rep && rep.requestedTier === 'low' && rep.appliedSeaTier === 'low' && !rep.hasNaN
      && !/state\.currentTier = newTier;/.test(seaLodSrc);
    gov.dispose();
  } catch (e) { seaLodRuntimeOk = false; }
  check('F257', '15-sea-lod-governor halfExt overflow, odd positions, tier proto norm', seaLodRuntimeOk, `runtimeOk=${seaLodRuntimeOk}`);

  // --- F258: maritime.js, ais.js, traffic.js (synced 3x) ---
  const aisMod = await import(pathToFileURL(path.join(TWIN, 'maritime', 'src', 'ais.js')).href);
  let aisOk = false;
  try {
    const a = new aisMod.AISAdapter();
    a.on(null);
    a.on('bad');
    a._emit([{ mmsi: 1 }], 'live');
    let staleEmits = 0;
    class FakeWS {
      constructor(u) { this.u = u; FakeWS.last = this; }
      close() {}
    }
    const sp = new aisMod.ServerProxyAIS('wss://x.test/ais', { WebSocketImpl: FakeWS });
    sp.on(() => staleEmits++);
    sp.start();
    const oldWs = FakeWS.last;
    sp.stop();
    staleEmits = 0;
    if (oldWs && oldWs.onmessage) oldWs.onmessage({ data: JSON.stringify({ vessels: [{ mmsi: 2 }] }) });
    if (oldWs && oldWs.onclose) oldWs.onclose();
    aisOk = staleEmits === 0;
  } catch (e) { aisOk = false; }
  check('F258', 'maritime/src/ais.js on(null) & stale WebSocket callback guard', aisOk, `aisOk=${aisOk}`);

  const marGuardsOk = /if\s*\(\s*!Number\.isFinite\(fx\)\s*\|\|\s*!Number\.isFinite\(fz\)/.test(marSrc)
    && /if\s*\(\s*!T\s*\|\|\s*!o\s*\|\|\s*typeof o !== 'object'\s*\)/.test(marSrc)
    && /boats\.add\(/.test(marSrc)
    && /poseOnWaves\([\s\S]{0,160}const safeL = Number\.isFinite\(L\) && L > 0\.1/.test(trSrc)
    && /Number\.isFinite\(v\.length\) && v\.length > 0/.test(trSrc);
  const parityOk = ['maritime.js', 'src/ais.js', 'src/traffic.js'].every(rel => {
    const b1 = fs.readFileSync(path.join(TWIN, 'maritime', rel));
    const b2 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', rel));
    const b3 = fs.readFileSync(path.join(TWIN, 'preview', 'world', 'mods', 'maritime', rel));
    return Buffer.compare(b1, b2) === 0 && Buffer.compare(b1, b3) === 0;
  });
  check('F258', 'maritime.js NaN att0/depthAt, boat dispose, traffic guards & 3x parity', marGuardsOk && parityOk, `marGuardsOk=${marGuardsOk} parityOk=${parityOk}`);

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
    await page.waitForTimeout(900);

    const live = await page.evaluate(() => {
      const out = { faults: (window.YZW && YZW.faults) ? YZW.faults.length : -1 };
      // 1. Live maritime depthAt(NaN, NaN) check!
      try {
        const M = window.YZW && YZW.world && YZW.world.maritime;
        if (M && typeof M.depthAt === 'function') {
          const d = M.depthAt(NaN, NaN);
          out.marDepthNanOk = Number.isFinite(d) && d === -5 || d === 250;
          out.marDepthNanVal = d;
        } else {
          out.marDepthNanOk = true;
          out.marDepthNote = 'no-maritime-yet';
        }
      } catch (e) { out.marDepthNanOk = false; out.marErr = String(e); }

      // 2. Live ESHSeaLodGovernor odd-length positions & huge halfExt
      try {
        if (window.ESHSeaLodGovernor) {
          const bs = window.ESHSeaLodGovernor.computeBoundingSphereSafe(new Float32Array([0, 0, 0, 10, 0, 0, 77]));
          const rg = window.ESHSeaLodGovernor.buildSingleRingGeometry({ cells: 4, halfExtentM: 1e308 }, { x: 0, z: 0 });
          out.seaLodLiveOk = bs.hasNaN === false && !rg.boundingSphere.hasNaN && Number.isFinite(rg.cellSizeM);
        } else {
          out.seaLodLiveOk = false;
        }
      } catch (e) { out.seaLodLiveOk = false; out.seaLodErr = String(e); }

      // 3. Live YZChess presence + 0 faults
      try {
        out.chessLiveOk = !!(window.YZChess && typeof YZChess.sit === 'function' && typeof YZChess.leave === 'function');
      } catch (e) { out.chessLiveOk = false; }

      return out;
    });

    check('BROWSER_live', 'maritime depthAt(NaN) live', live.marDepthNanOk, JSON.stringify(live));
    check('BROWSER_live', 'ESHSeaLodGovernor live edge cases', live.seaLodLiveOk, `seaLodLiveOk=${live.seaLodLiveOk}`);
    check('BROWSER_live', 'YZChess + 0 faults/errs', live.chessLiveOk && live.faults === 0 && errs.length === 0, `chess=${live.chessLiveOk} faults=${live.faults} errs=${errs.length}`);

    if (MODE === 'after') {
      if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, 'dh55_world_after.jpg'), type: 'jpeg', quality: 75 });
    }
  } finally {
    await browser.close();
    srv.close();
  }

  const pass = results.filter(r => r.ok).length;
  const findings = results.filter(r => !r.ok).length;
  fs.writeFileSync(OUT, JSON.stringify({ mode: MODE, pass, findings, errs, results }, null, 2));
  console.log(`\nDEEP_HUNT_R55 (${MODE}): PASS=${pass} FINDINGS=${findings} ERRS=${errs.length}`);
  process.exit(findings > 0 || errs.length > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
