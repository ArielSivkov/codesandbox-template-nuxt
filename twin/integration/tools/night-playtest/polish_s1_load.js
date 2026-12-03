// Polish Stage 1: Load & First Paint Profiler (phone 412x915, ?auto&tier=medium&nat=0&nointro)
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

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const { chromium } = (() => {
  for (const m of [process.env.PW_MODULE, 'playwright', 'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright', 'C:/27Devs/_work/pw/node_modules/playwright-core'].filter(Boolean)) {
    try { return require(m); } catch (e) {}
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [process.env.PW_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/msedge.exe'].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const tag = process.argv.includes('--after') ? 'after' : 'before';
const runs = +(process.argv.find(a => a.startsWith('--runs=')) || '--runs=2').split('=')[1];

(async () => {
  const rootDir = path.resolve(__dirname, '../..');
  const { server, port } = await startStaticServer(rootDir);
  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const results = [];
  try {
    for (let i = 0; i < runs; i++) {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      const t0 = Date.now();
      const url = `http://127.0.0.1:${port}/world/index.html?auto&tier=medium&nat=0&nointro`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const dclWall = Date.now() - t0;
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 60000 });
      const playableWall = Date.now() - t0;
      await page.waitForTimeout(1500);
      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] || {};
        const paints = {};
        for (const p of performance.getEntriesByType('paint')) paints[p.name] = Math.round(p.startTime);
        const plugins = (YZW.plugins() || []).slice().sort((a, b) => (b.initMs || 0) - (a.initMs || 0));
        const topPlugins = plugins.slice(0, 15).map(p => ({ id: p.id, state: p.state, initMs: p.initMs }));
        const totalPluginInitMs = plugins.reduce((s, p) => s + (p.initMs || 0), 0);
        const nonCoreOn = plugins.filter(p => p.state === 'on').length;
        return {
          dclMs: Math.round(nav.domContentLoadedEventEnd || 0),
          loadEventMs: Math.round(nav.loadEventEnd || 0),
          paints,
          startMs: Math.round(YZW.world.stats.startMs || 0),
          tilesLoaded: G27.W.tiles.size,
          tilesBuilt: [...G27.W.tiles.values()].filter(t => t.blds).length,
          buildMs: Math.round(G27.W.stats.buildMs || 0),
          builds: G27.W.stats.builds || 0,
          calls: YZW.world.stats.calls,
          tris: YZW.world.stats.tris,
          faults: YZW.faults.length,
          nonCoreOn,
          totalPluginInitMs,
          topPlugins,
        };
      });
      results.push({ run: i + 1, dclWall, playableWall, errs, ...metrics });
      await ctx.close();
    }
    const avgPlayable = Math.round(results.reduce((s, r) => s + r.playableWall, 0) / results.length);
    const avgStartMs = Math.round(results.reduce((s, r) => s + r.startMs, 0) / results.length);
    const out = { tag, avgPlayableWallMs: avgPlayable, avgStartMs, runs: results };
    fs.writeFileSync(path.join(__dirname, `POLISH_S1_${tag.toUpperCase()}.json`), JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
