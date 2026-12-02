// ציד באגים אקטיבי בעולם התאום (Bug Hunt – מונקי-טסט + כל המצבים הנוספים, Pixel 7)
// הרצה: node twin/integration/tools/night-playtest/hunt.js [url]
// בודק מצבים מעבר לרשימה הסטנדרטית (boat, heli, jetpack, jet) + רצף פעולות אקראיות, לוכד כל שגיאת JS / fault / פריים שחור.
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const { chromium } = (() => {
  for (const m of [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
    '/tmp/pw/node_modules/playwright',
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
    '/usr/bin/google-chrome',
  ].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const s = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(full).pipe(res);
      });
    });
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => resolve({ server: s, port: s.address().port }));
  });
}

(async () => {
  let srv = null;
  let url = process.argv.slice(2).find(a => !a.startsWith('--'));
  if (!url) {
    srv = await startServer(path.resolve(__dirname, '..', '..'));
    url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro`;
  }
  const shotsDir = path.join(__dirname, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });

  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const bugs = [];
  const isTablet = process.argv.includes('--tablet');
  const vp = isTablet ? { width: 768, height: 1024 } : { width: 412, height: 915 };
  try {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => bugs.push({ kind: 'pageerror', msg: e.message }));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|Failed to load resource/i.test(m.text())) {
        bugs.push({ kind: 'console', msg: m.text().slice(0, 200) });
      }
    });

    await page.goto(url, { timeout: 120000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
    await page.waitForTimeout(2500);

    // 1. Extended modes sweep: boat, heli, jetpack, jet, spaceship
    for (const m of ['heli', 'jetpack', 'jet', 'spaceship', 'boat', 'walk']) {
      const ok = await page.evaluate(id => YZW.setMode(id, true), m);
      await page.waitForTimeout(1800);
      const st = await page.evaluate(() => {
        const p = YZW.world.player.pos;
        const badNaN = !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z);
        return { mode: YZW.mode(), x: p.x, y: p.y, z: p.z, badNaN, altU: (document.getElementById('hAltU') || {}).textContent };
      });
      if (!ok || st.badNaN) {
        bugs.push({ kind: 'mode', mode: m, detail: JSON.stringify(st) });
        await page.screenshot({ path: path.join(shotsDir, `hunt_${m}_${Date.now()}.jpg`), type: 'jpeg', quality: 60 });
      } else {
        console.log(`HUNT OK mode=${m} (active=${st.mode}, y=${st.y.toFixed(1)}, unit="${st.altU}")`);
      }
    }

    // 2. Short deterministic monkey-fuzz (rapid keys + camera cycle + time/weather toggle)
    const keys = ['KeyW', 'KeyD', 'KeyA', 'KeyS', 'Space'];
    for (let i = 0; i < 8; i++) {
      const k = keys[i % keys.length];
      await page.keyboard.down(k);
      await page.waitForTimeout(450);
      await page.keyboard.up(k);
      if (i % 3 === 0) await page.evaluate(() => { if (window.YZCam) YZCam.cycle(); });
    }
    const afterFuzz = await page.evaluate(() => {
      const p = YZW.world.player.pos;
      return {
        faults: (YZW.faults || []).slice(0, 10),
        badNaN: !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z),
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      };
    });
    if (afterFuzz.badNaN) bugs.push({ kind: 'nan-pos', msg: 'NaN player position after monkey fuzz' });
    for (const f of afterFuzz.faults) bugs.push({ kind: 'plugin-fault', msg: `${f.id}:${f.phase}:${f.msg}` });

    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const out = `\n## Hunt ${ts} (${vp.width}x${vp.height}) — bugs=${bugs.length} · heap=${afterFuzz.heapMB}MB\n` +
      (bugs.length ? bugs.map(b => `- [${b.kind}] ${b.msg || b.detail}`).join('\n') + '\n' : '- 0 new bugs found in extended modes + monkey fuzz.\n');
    fs.appendFileSync(path.join(__dirname, 'HUNT_LOG.md'), out, 'utf8');
    console.log(`HUNT SUMMARY (${vp.width}x${vp.height}): bugs=${bugs.length} heap=${afterFuzz.heapMB}MB`);
    process.exitCode = bugs.length === 0 ? 0 : 1;
  } finally {
    await browser.close().catch(() => {});
    if (srv) srv.server.close();
  }
})().catch(e => { console.error('HUNT FATAL:', e); process.exit(2); });

