// Capture matched camera angles of Ha'Erez + Ashdod Chess Club + Chess Table for before/after ΔE comparison.
// Usage: node twin/integration/tools/haerez-look/capture_views.js <before|after> [outDir]
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const HERE = __dirname;
const WORLD_DIR = path.resolve(HERE, '..', '..', 'world');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const { chromium } = (() => {
  const cands = [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
    '/tmp/pw/node_modules/playwright',
  ].filter(Boolean);
  for (const m of cands) { try { return require(m); } catch (e) {} }
  throw new Error('Playwright not found');
})();

// Camera poses in tile sample frame (ITM_real = sample + 1507.82, 757.76)
// Angles matched to night-2026-11-30-{1,2,3,4}.jpg + day views of Ha'Erez & ?at=164771,634185
const VIEWS = [
  {
    id: 'photo4_club_school_night',
    photo: 'night-2026-11-30-4.jpg',
    E: 164765.8, N: 634196.4, eh: 1.45, h: 298, p: 2, fovV: 56,
    ymd: '2026-11-30', min: 23 * 60 + 27, cloud: 0.35,
    note: 'Matched to night-2026-11-30-4.jpg: Chess Club facade/stairs/railing/dumpster on right, Geulim School blue gate & building ahead',
  },
  {
    id: 'photo2_opposite_night',
    photo: 'night-2026-11-30-2.jpg',
    E: 164768.5, N: 634188.0, eh: 1.35, h: 168, p: 4, fovV: 56,
    ymd: '2026-11-30', min: 23 * 60 + 26, cloud: 0.35,
    note: 'Matched to night-2026-11-30-2.jpg: opposite side of parking lot (w543568901, garden wall, dark slat fence, bins, cool pergola LED, trees)',
  },
  {
    id: 'photo3_haerez_villa_night',
    photo: 'night-2026-11-30-3.jpg',
    E: 164760.5, N: 634185.0, eh: 1.35, h: 205, p: 1, fovV: 54,
    ymd: '2026-11-30', min: 23 * 60 + 27, cloud: 0.35,
    note: 'Matched to night-2026-11-30-1/3.jpg: looking SSW down Ha\'Erez (modern grey villa + black garage gate on right, garden wall + electric cabinet + lamp + parked car on left)',
  },
  {
    id: 'chess_table_day',
    photo: null,
    E: 164768.0, N: 634180.5, eh: 1.85, h: 22, p: -6, fovV: 58,
    ymd: '2026-11-23', min: 13 * 60 + 30, cloud: 0.10,
    note: 'Day view of ?nat=0&at=164771,634185: outdoor chess table & plaza in foreground, Ashdod Chess Club facade, stairs, railing, roof sign, and Geulim School gate',
  },
  {
    id: 'haerez_street_day',
    photo: null,
    E: 164746.5, N: 634144.0, eh: 1.6, h: 23.6, p: 2, fovV: 54,
    ymd: '2026-11-23', min: 13 * 60 + 30, cloud: 0.10,
    note: 'Day view looking NNE along Ha\'Erez Street toward Chess Club (matches catalog 055/062/064)',
  },
  {
    id: 'haerez_overview_day',
    photo: null,
    E: 164742.0, N: 634136.0, eh: 24.0, h: 26, p: -28, fovV: 56,
    ymd: '2026-11-23', min: 13 * 60 + 30, cloud: 0.10,
    note: 'Elevated oblique overview of Ha\'Erez street, Chess Club, Chess Plaza, and Geulim School boundary + phone budget check',
  },
];

(async () => {
  const tag = process.argv[2] || 'before';
  const outDir = process.argv[3] ? path.resolve(process.argv[3]) : path.join(HERE, 'shots', tag);
  fs.mkdirSync(outDir, { recursive: true });
  const { server, port } = await startServer(WORLD_DIR);
  let browser;
  try {
    const launchOpts = {
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    };
    const chromeWin = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    if (fs.existsSync(chromeWin)) launchOpts.executablePath = chromeWin;
    browser = await chromium.launch(launchOpts);
    const ctx = await browser.newContext({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.setDefaultTimeout(120000);
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|404|net::ERR/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200));
    });

    await page.addInitScript(() => {
      const iv = setInterval(() => {
        if (!window.YZW) return;
        clearInterval(iv);
        YZW.register({
          id: 'haerez-compare-cam', name: 'מצלמת השוואת הארז', dept: 'test', order: 99,
          init() {},
          modes: [{
            id: 'haerezcam', name: 'השוואה', icon: '📷', enter() {},
            update(dt, w) {
              const P = window.__hpose;
              if (!P) return null;
              const c = w.camera;
              c.position.set(P.x, P.y, P.z);
              c.lookAt(
                P.x + Math.sin(P.h) * Math.cos(P.p) * 15,
                P.y + Math.sin(P.p) * 15,
                P.z - Math.cos(P.h) * Math.cos(P.p) * 15
              );
              c.fov = P.fovV;
              c.near = 0.2;
              c.updateProjectionMatrix();
              if (w.sky) w.sky.position.copy(c.position);
              return { x: P.x - Math.sin(P.h) * 3, y: P.y - P.eh, z: P.z + Math.cos(P.h) * 3, speed: 0 };
            },
          }],
        });
      }, 5);
    });

    const tier = process.env.TIER || 'medium';
    const url = `http://127.0.0.1:${port}/index.html?auto&nointro&clean=1&nat=0&at=164771,634185&tier=${tier}`;
    const t0 = Date.now();
    await page.goto(url);
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
    // Wait for livestreet, beautyday club, and chess station to finish building (livestreet defers 6s on boot)
    await page.waitForFunction(() => {
      const ls = window.YZLiveStreet, bd = window.YZBeautyDay, ch = window.YZChess;
      return !!(ls && ls.built && bd && bd.club && ch && ch.group);
    }, null, { timeout: 90000 });
    await page.waitForTimeout(2000);

    const report = { tag, tier, loadMs: Date.now() - t0, views: {}, errors: [] };
    for (const v of VIEWS) {
      await page.evaluate((v) => {
        const W = YZW.world;
        const s = W.coords.toScene(v.E, v.N);
        const gy = Math.max(0, W.data.H(s.x, s.z));
        const pl = W.scene.getObjectByName('player');
        if (pl) pl.visible = false;
        // Move spawned player car out of comparison frame so it doesn't occlude the scene
        if (W.G27 && W.G27.S && W.G27.S.car && !window.__carMoved) {
          W.G27.S.car.x += 200; W.G27.S.car.z += 200; window.__carMoved = true;
        }
        if (window.YZArielCar && YZArielCar.group) YZArielCar.group.visible = false;
        W.scene.traverse(o => { if (/^(car|ariel)/i.test(o.name || '')) o.visible = false; });
        YZW.setWeather({ cloud: v.cloud, rain: 0, windSpeed: 3, aqi: 30 });
        YZW.setTime({ ymd: v.ymd });
        YZW.setTime({ min: v.min, rate: 0 });
        window.__hpose = {
          x: s.x, y: gy + v.eh, z: s.z, eh: v.eh,
          h: v.h * Math.PI / 180, p: v.p * Math.PI / 180, fovV: v.fovV,
        };
        YZW.setMode('haerezcam');
      }, v);
      await page.evaluate(async () => {
        const R = YZW.world.renderer;
        const f0 = R.info.render.frame, ts = Date.now();
        while (R.info.render.frame - f0 < 12 && Date.now() - ts < 45000) await new Promise(r => setTimeout(r, 60));
      });
      const outPng = path.join(outDir, v.id + '.png');
      await page.screenshot({ path: outPng });
      const stats = await page.evaluate(() => {
        const W = YZW.world;
        return {
          calls: W.stats.calls,
          tris: W.stats.tris,
          faults: YZW.faults.length,
          tier: W.quality.tier,
          lsStats: window.YZLiveStreet ? YZLiveStreet.stats : null,
          clubMeta: window.YZBeautyDay && YZBeautyDay.club ? YZBeautyDay.club.userData : null,
        };
      });
      report.views[v.id] = Object.assign({ file: v.id + '.png', photo: v.photo }, stats);
      console.log(`[${tag}] ${v.id}: calls=${stats.calls} tris=${stats.tris} faults=${stats.faults}`);
    }
    report.errors = errs;
    fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(report, null, 2));
    console.log(`Saved ${Object.keys(report.views).length} shots to ${outDir} (errors=${errs.length})`);
    if (errs.length) console.log('Errors:', errs.slice(0, 5));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
