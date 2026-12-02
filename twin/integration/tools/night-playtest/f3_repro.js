// Targeted Finding 3 reproduction: spaceship climb to 2.5 km, 6.5 km, 11.5 km and look toward ground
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
    process.env.PW_MODULE, 'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
  ].filter(Boolean)) { try { return require(m); } catch (e) {} }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean)) { if (fs.existsSync(p)) return p; }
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
        res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

async function sampleFrameStats(page) {
  const buf = await page.screenshot({ type: 'jpeg', quality: 65 });
  const dataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
  const stats = await page.evaluate(url => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const tmp = document.createElement('canvas'); tmp.width = 64; tmp.height = 64;
      const ctx = tmp.getContext('2d'); ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(0, 0, 64, 64).data;
      const n = 64 * 64; let dark = 0; const buckets = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r < 18 && g < 18 && b < 18) dark++;
        const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      let maxB = 0; for (const v of buckets.values()) if (v > maxB) maxB = v;
      resolve({ ok: true, darkPct: +(dark * 100 / n).toFixed(1), uniformPct: +(maxB * 100 / n).toFixed(1), colors: buckets.size });
    };
    img.onerror = () => resolve({ ok: false });
    img.src = url;
  }), dataUrl);
  return { stats, buf };
}

(async () => {
  const integrationRoot = path.resolve(__dirname, '..', '..');
  const srv = await startStaticServer(integrationRoot);
  const url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro`;
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(url, { timeout: 120000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
    await page.waitForFunction(() => {
      const av = (YZW.plugins() || []).find(x => x.id === 'aviation');
      return !av || av.state === 'on';
    }, null, { timeout: 35000 }).catch(() => {});
    await page.waitForTimeout(1000);

    await page.evaluate(() => YZW.setMode('spaceship', true));
    await page.waitForTimeout(1000);

    // Helper: steer pitch smoothly toward targetPitchDeg (using camera forward y) while climbing to targetAltM
    async function climbAndLook(targetAltM, tag, maxSec = 45) {
      const t0 = Date.now();
      while (Date.now() - t0 < maxSec * 1000) {
        const st = await page.evaluate((targetAlt) => {
          const W = YZW.world, p = W.player.pos;
          const dir = W.camera.getWorldDirection(new THREE.Vector3());
          const pitchDeg = Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180 / Math.PI;
          W.G27.input.up = true;
          // Hold pitch near +55 deg while climbing
          const err = 55 - pitchDeg;
          W.G27.input.y = Math.max(-0.8, Math.min(0.8, -err / 35));
          return { y: p.y, pitchDeg: +pitchDeg.toFixed(1), spd: +(W.player.speed * 3.6).toFixed(0) };
        }, targetAltM);
        if (st.y >= targetAltM) break;
        await page.waitForTimeout(250);
      }
      // Pitch down toward -35 deg so camera looks directly at the ground below
      const tLook = Date.now();
      while (Date.now() - tLook < 6000) {
        const pitchDeg = await page.evaluate(() => {
          const W = YZW.world;
          const dir = W.camera.getWorldDirection(new THREE.Vector3());
          const pd = Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180 / Math.PI;
          W.G27.input.up = false;
          const err = -35 - pd;
          W.G27.input.y = Math.max(-0.8, Math.min(0.8, -err / 25));
          return pd;
        });
        if (pitchDeg < -25) break;
        await page.waitForTimeout(200);
      }
      await page.evaluate(() => { YZW.world.G27.input.y = 0; YZW.world.G27.input.up = false; });
      await page.waitForTimeout(400);

      const info = await page.evaluate(() => {
        const W = YZW.world, p = W.player.pos, fog = W.scene.fog;
        const dir = W.camera.getWorldDirection(new THREE.Vector3());
        return {
          altM: +Math.max(0, p.y - Math.max(0, W.data.H(p.x, p.z))).toFixed(1),
          y: +p.y.toFixed(1),
          speedKmh: +(W.player.speed * 3.6).toFixed(1),
          camPitchDeg: +(Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180 / Math.PI).toFixed(1),
          camFar: W.camera.far,
          fogNear: fog ? fog.near : null,
          fogFar: fog ? fog.far : null,
          yzFarOn: !!(window.YZFar && YZFar.on),
          hudAlt: (document.getElementById('hAlt') || {}).textContent,
          hudAltU: (document.getElementById('hAltU') || {}).textContent,
        };
      });
      const { stats, buf } = await sampleFrameStats(page);
      const shotFile = `f3_spaceship_${tag}.jpg`;
      fs.writeFileSync(path.join(SHOTS_DIR, shotFile), buf);
      const row = { tag, ...info, ...stats, shot: `shots/${shotFile}` };
      console.log(`F3 [${tag}] alt=${row.altM}m pitch=${row.camPitchDeg}deg camFar=${row.camFar} fog=${row.fogNear}-${row.fogFar} yzFar=${row.yzFarOn} uniform=${row.uniformPct}% colors=${row.colors} dark=${row.darkPct}% shot=${row.shot}`);
      return row;
    }

    const rows = [];
    rows.push(await climbAndLook(2500, '2_5km', 25));
    rows.push(await climbAndLook(6500, '6_5km', 35));
    rows.push(await climbAndLook(11000, '11km', 45));

    fs.writeFileSync(path.join(__dirname, 'F3_REPRO_RESULTS.json'), JSON.stringify({ ts: new Date().toISOString(), rows }, null, 2), 'utf8');
    await ctx.close();
  } finally {
    await browser.close();
    srv.server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
