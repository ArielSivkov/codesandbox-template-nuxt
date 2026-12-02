// Block 3 Diagnostics (lane l029): Finding 8 (3x cold load), Finding 6 (car_10s draw calls/tris + top-3 groups), Finding 3 (spaceship 2-12 km far field repro)
// Run: node twin/integration/tools/night-playtest/block3_diagnostics.js
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
};

const { chromium } = (() => {
  for (const m of [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
  ].filter(Boolean)) {
    try { return require(m); } catch (e) { /* next */ }
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const OUT_DIR = __dirname;
const SHOTS_DIR = path.join(OUT_DIR, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

async function sampleFrameStats(page) {
  const buf = await page.screenshot({ type: 'jpeg', quality: 60 });
  const dataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
  const stats = await page.evaluate(url => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const tmp = document.createElement('canvas');
      tmp.width = 64; tmp.height = 64;
      const ctx = tmp.getContext('2d');
      ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(0, 0, 64, 64).data;
      const n = 64 * 64;
      let dark = 0;
      const buckets = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r < 18 && g < 18 && b < 18) dark++;
        const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      let maxB = 0;
      for (const v of buckets.values()) if (v > maxB) maxB = v;
      resolve({
        ok: true,
        darkPct: +(dark * 100 / n).toFixed(1),
        uniformPct: +(maxB * 100 / n).toFixed(1),
        colors: buckets.size,
      });
    };
    img.onerror = () => resolve({ ok: false });
    img.src = url;
  }), dataUrl);
  return { stats, buf };
}

async function holdKey(page, code, ms) {
  await page.keyboard.down(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev); document.dispatchEvent(ev);
    const cv = document.querySelector('canvas'); if (cv) cv.dispatchEvent(ev);
  }, { code, down: true });
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev); document.dispatchEvent(ev);
    const cv = document.querySelector('canvas'); if (cv) cv.dispatchEvent(ev);
  }, { code, down: false });
}

async function inspectSceneGroups(page) {
  return await page.evaluate(() => {
    const W = YZW.world;
    const r = W.renderer;
    const d = YZW.diag ? YZW.diag() : {};
    const shadowOn = !!(r && r.shadowMap && r.shadowMap.enabled);
    const groups = [];
    for (let idx = 0; idx < W.scene.children.length; idx++) {
      const root = W.scene.children[idx];
      let calls = 0, shadowCalls = 0, tris = 0, meshes = 0, instanced = 0, hidden = !root.visible;
      const sampleNames = new Set();
      function walk(obj, vis) {
        const v = vis && obj.visible;
        if (!v) return;
        if (obj.isMesh || obj.isLine || obj.isPoints) {
          const g = obj.geometry;
          let count = 1;
          if (obj.isInstancedMesh) { count = obj.count || 0; instanced++; }
          else meshes++;
          if (count > 0 && g) {
            calls++;
            if (obj.castShadow && shadowOn) shadowCalls++;
            let t = 0;
            if (obj.isMesh) {
              if (g.index) t = Math.floor(g.index.count / 3);
              else if (g.attributes && g.attributes.position) t = Math.floor(g.attributes.position.count / 3);
              t *= count;
            }
            tris += t;
            if (obj.name && sampleNames.size < 4) sampleNames.add(obj.name);
          }
        }
        if (obj.children) for (const c of obj.children) walk(c, v);
      }
      walk(root, true);
      if (calls > 0 || tris > 0) {
        const label = root.name || (root.userData && (root.userData.plugin || root.userData.kind)) || `${root.type}#${idx}`;
        groups.push({
          label,
          type: root.type,
          calls,
          shadowCalls,
          totalEstCalls: calls + shadowCalls,
          tris,
          meshes,
          instanced,
          samples: Array.from(sampleNames),
        });
      }
    }
    groups.sort((a, b) => b.tris - a.tris);
    const byCalls = [...groups].sort((a, b) => b.totalEstCalls - a.totalEstCalls);
    return {
      diag: d,
      renderInfo: r ? { calls: r.info.render.calls, triangles: r.info.render.triangles, geometries: r.info.memory.geometries, textures: r.info.memory.textures } : null,
      shadowOn,
      topByTris: groups.slice(0, 6),
      topByCalls: byCalls.slice(0, 6),
    };
  });
}

(async () => {
  const integrationRoot = path.resolve(__dirname, '..', '..');
  const srv = await startStaticServer(integrationRoot);
  const url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro`;
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const out = { ts: new Date().toISOString(), f8_coldLoads: [], f6_car: null, f3_spaceship: null };
  try {
    // 1. Finding 8: 3 fresh cold-load measurements (no cache, new browser context each run)
    let keepCtx = null, keepPage = null;
    for (let i = 1; i <= 3; i++) {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      const t0 = Date.now();
      await page.goto(url, { timeout: 120000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
      const wallSec = +((Date.now() - t0) / 1000).toFixed(2);
      const info = await page.evaluate(() => ({
        startMs: YZW.world.stats.startMs,
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
        diag: YZW.diag ? YZW.diag() : null,
      }));
      const row = { run: i, ts: new Date().toISOString().slice(11, 19), wallSec, internalSec: +(info.startMs / 1000).toFixed(2), heapMB: info.heapMB };
      out.f8_coldLoads.push(row);
      console.log(`F8 COLD #${i}: wall=${row.wallSec}s internal=${row.internalSec}s heap=${row.heapMB}MB`);
      if (i < 3) await ctx.close();
      else { keepCtx = ctx; keepPage = page; }
    }

    // 2. Finding 6: Car 10s draw calls & triangles at start/end + top-3 heaviest object groups
    const page = keepPage;
    await page.waitForTimeout(2000);
    await page.evaluate(() => YZW.setMode('car'));
    await page.waitForTimeout(1500);
    const carStartPos = await page.evaluate(() => ({ ...YZW.world.player.pos }));
    const carStart = await inspectSceneGroups(page);
    await holdKey(page, 'KeyW', 10000);
    const carEndPos = await page.evaluate(() => ({ ...YZW.world.player.pos }));
    const carEnd = await inspectSceneGroups(page);
    const carDist = +Math.hypot(carEndPos.x - carStartPos.x, carEndPos.z - carStartPos.z).toFixed(2);
    out.f6_car = { distM: carDist, start: carStart, end: carEnd };
    console.log(`F6 CAR START: calls=${carStart.renderInfo.calls} tris=${carStart.renderInfo.triangles} fps=${carStart.diag.fps}`);
    console.log(`F6 CAR END (${carDist}m): calls=${carEnd.renderInfo.calls} tris=${carEnd.renderInfo.triangles} fps=${carEnd.diag.fps}`);
    console.log('F6 TOP BY TRIS:', JSON.stringify(carEnd.topByTris.slice(0, 4)));
    console.log('F6 TOP BY CALLS:', JSON.stringify(carEnd.topByCalls.slice(0, 4)));

    // 3. Finding 3: Spaceship 2-12 km far field reproduction
    await page.waitForFunction(() => {
      const av = (YZW.plugins() || []).find(x => x.id === 'aviation');
      return !av || av.state === 'on';
    }, null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => YZW.setMode('spaceship', true));
    await page.waitForTimeout(1500);

    // Wait a moment, then pitch up (G27.input.y = -1 -> pitch = +1 nose up) + throttle up (G27.input.up = true) to climb naturally through 2km -> 6km -> 10-12km!
    const samples = [];
    async function captureShip(tag) {
      const state = await page.evaluate(() => {
        const W = YZW.world;
        const p = W.player.pos;
        const ground = Math.max(0, W.data.H(p.x, p.z));
        const fog = W.scene.fog;
        return {
          mode: YZW.mode(),
          altM: +(p.y - ground).toFixed(1),
          y: +p.y.toFixed(1),
          speedKmh: +(W.player.speed * 3.6).toFixed(1),
          camFar: W.camera.far,
          camPitchDeg: +(Math.asin(Math.max(-1, Math.min(1, W.camera.getWorldDirection(new THREE.Vector3()).y))) * 180 / Math.PI).toFixed(1),
          fogNear: fog ? fog.near : null,
          fogFar: fog ? fog.far : null,
          yzFarOn: !!(window.YZFar && YZFar.on),
          faults: (YZW.faults || []).length,
        };
      });
      const { stats, buf } = await sampleFrameStats(page);
      const shotName = `f3_spaceship_${tag}.jpg`;
      fs.writeFileSync(path.join(SHOTS_DIR, shotName), buf);
      const rec = { tag, ...state, ...stats, shot: `shots/${shotName}` };
      samples.push(rec);
      console.log(`F3 [${tag}] alt=${rec.altM}m camFar=${rec.camFar} fog=${rec.fogNear}-${rec.fogFar} yzFar=${rec.yzFarOn} uniform=${rec.uniformPct}% colors=${rec.colors} dark=${rec.darkPct}%`);
      return rec;
    }

    await captureShip('start_1_5km');

    // Pitch up & climb to >= 2.5km, then >= 6km, then >= 10km (aiming nose down briefly before each shot to look at ground below)
    async function climbTo(targetAltM, maxMs) {
      const t0 = Date.now();
      await page.evaluate(() => {
        YZW.world.G27.input.up = true;
        YZW.world.G27.input.y = -0.85; // pitch = -inp.y = +0.85 (nose up)
      });
      while (Date.now() - t0 < maxMs) {
        await page.waitForTimeout(400);
        const alt = await page.evaluate(() => YZW.world.player.pos.y);
        if (alt >= targetAltM) break;
      }
      // Level & pitch down briefly so camera looks toward the ground below
      await page.evaluate(() => {
        YZW.world.G27.input.up = false;
        YZW.world.G27.input.y = 0.7; // nose down toward ground
      });
      await page.waitForTimeout(1600);
      await page.evaluate(() => { YZW.world.G27.input.y = 0; });
      await page.waitForTimeout(400);
    }

    await climbTo(2600, 15000);
    await captureShip('2_6km');

    await climbTo(6500, 20000);
    await captureShip('6_5km');

    await climbTo(10500, 22000);
    await captureShip('10_5km');

    out.f3_spaceship = samples;
    await keepCtx.close();

    fs.writeFileSync(path.join(OUT_DIR, 'BLOCK3_DIAG_RESULTS.json'), JSON.stringify(out, null, 2), 'utf8');
    console.log('BLOCK3 DIAGNOSTICS SAVED -> BLOCK3_DIAG_RESULTS.json');
  } finally {
    await browser.close();
    srv.server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
