// Live browser verification for Finding 18 (#toast vs #prompt and #mm HUD overlap)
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
  const url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro`;
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  let fails = 0;
  try {
    for (const [w, h, mobile] of [[412, 915, true], [360, 800, true], [768, 1024, true]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(url, { timeout: 120000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
      await page.waitForTimeout(400);

      // Switch to drone mode (simultaneously triggers toast AND #prompt!)
      await page.evaluate(() => { YZW.world.G27.setMode('drone'); });
      await page.waitForTimeout(350);

      const during = await page.evaluate(() => {
        const toast = document.getElementById('toast');
        const prompt = document.getElementById('prompt');
        const mm = document.getElementById('mm');
        const top = document.getElementById('top');
        const tr = toast.getBoundingClientRect();
        const mr = mm.getBoundingClientRect();
        const topr = top.getBoundingClientRect();
        const rectsOverlap = (a, b) => a.width > 0 && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        return {
          hasBodyClass: document.body.classList.contains('yz-toast-open'),
          toastDisp: getComputedStyle(toast).display,
          promptVis: getComputedStyle(prompt).visibility,
          promptDisp: getComputedStyle(prompt).display,
          toastRect: { l: Math.round(tr.left), t: Math.round(tr.top), r: Math.round(tr.right), b: Math.round(tr.bottom) },
          mmRect: { l: Math.round(mr.left), t: Math.round(mr.top), r: Math.round(mr.right), b: Math.round(mr.bottom) },
          overlapMm: rectsOverlap(tr, mr),
          overlapTop: rectsOverlap(tr, topr),
        };
      });
      if (w === 412) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'f18_after_412_toast.jpg'), type: 'jpeg', quality: 82 });
      }

      // Wait for toast timer (simulation dt under SwiftShader) to expire and verify #prompt returns cleanly with zero HUD overlap
      await page.waitForFunction(() => !document.body.classList.contains('yz-toast-open'), null, { timeout: 25000 });
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => {
        const prompt = document.getElementById('prompt');
        const mm = document.getElementById('mm');
        const eye = document.getElementById('yzEye');
        const hudp = document.getElementById('yzHUDp');
        const pr = prompt.getBoundingClientRect();
        const rectsOverlap = (a, b) => a.width > 0 && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        return {
          hasBodyClass: document.body.classList.contains('yz-toast-open'),
          toastDisp: getComputedStyle(document.getElementById('toast')).display,
          promptVis: getComputedStyle(prompt).visibility,
          promptDisp: getComputedStyle(prompt).display,
          promptRect: { l: Math.round(pr.left), t: Math.round(pr.top), r: Math.round(pr.right), b: Math.round(pr.bottom) },
          promptOverlapMm: mm ? rectsOverlap(pr, mm.getBoundingClientRect()) : false,
          promptOverlapEye: eye ? rectsOverlap(pr, eye.getBoundingClientRect()) : false,
          promptOverlapHudp: hudp ? rectsOverlap(pr, hudp.getBoundingClientRect()) : false,
        };
      });
      if (w === 412) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'f18_after_412_prompt.jpg'), type: 'jpeg', quality: 82 });
      }

      const pass = during.hasBodyClass
        && during.toastDisp === 'block'
        && during.promptVis === 'hidden'
        && !during.overlapMm
        && !during.overlapTop
        && !after.hasBodyClass
        && after.toastDisp === 'none'
        && after.promptVis === 'visible'
        && after.promptDisp === 'block'
        && !after.promptOverlapMm
        && !after.promptOverlapEye
        && !after.promptOverlapHudp
        && errs.length === 0;
      if (!pass) fails++;
      console.log(`F18 [${w}x${h}] ${pass ? 'PASS' : 'FAIL'}:`, JSON.stringify({ during, after, errs: errs.length }));
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.server.close();
  }
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
