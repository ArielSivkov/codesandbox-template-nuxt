// Visual & pixel verification for Finding 12 fix at dist=3500, dist=1200, dist=5000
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

(async () => {
  const integrationRoot = path.resolve(__dirname, '..', '..');
  const srv = await startStaticServer(integrationRoot);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 638, height: 608 } });
    const distArg = process.argv.find(a => a.startsWith('--dists='));
    const atArg = process.argv.find(a => a.startsWith('--at='));
    const atBase = atArg ? atArg.slice(5) : '164772,634106';
    const tagArg = process.argv.find(a => a.startsWith('--tag='));
    const tagSfx = tagArg ? '_' + tagArg.slice(6) : '';
    const dists = distArg ? distArg.slice(8).split(',').map(Number).filter(Number.isFinite) : [1500, 3500, 5500, 8000];
    for (const dist of dists) {
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      const url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro&mode=dev&at=${atBase},${dist}`;
      await page.goto(url, { timeout: 120000 });
      await page.waitForFunction(() => window.YZFar && YZFar.ready && YZFar.on, null, { timeout: 120000 });
      await page.waitForTimeout(1800);
      const st = await page.evaluate(() => {
        const w = YZW.world, F = window.YZFar;
        const ocean = w.scene.getObjectByName('maritime-ocean');
        let fixedTiles = 0;
        for (const t of w.data.W.tiles.values()) if (t._seaBorderFixed) fixedTiles++;
        return {
          alt: F.view && Math.round(F.view.alt),
          dist: F.view && Math.round(F.view.dist),
          oceanVis: ocean && ocean.visible,
          uSeaBox: F.U && F.U.uSeaBox.value.toArray().map(n => Math.round(n)),
          fixedTiles,
          faults: (YZW.faults || []).length,
        };
      });
      const shotPath = path.join(SHOTS_DIR, `f12_after_${dist}${tagSfx}.jpg`);
      const buf = await page.screenshot({ path: shotPath, type: 'jpeg', quality: 82 });
      const px = await page.evaluate(dataUrl => new Promise(res => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          // Same sea region as f12_probe baseline (x: 485..630, y: 165..475)
          const d = g.getImageData(485, 165, 145, 310).data;
          let linePx = 0, maxLum = 0;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            if (lum > maxLum) maxLum = lum;
            if (lum > 35) linePx++;
          }
          res({ linePx, maxLum: +maxLum.toFixed(1) });
        };
        img.src = dataUrl;
      }), 'data:image/jpeg;base64,' + buf.toString('base64'));
      console.log(`AFTER dist=${dist}:`, JSON.stringify({ ...st, ...px, errs: errs.length }));
      await page.close();
    }
    await ctx.close();
  } finally {
    await browser.close();
    srv.server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
