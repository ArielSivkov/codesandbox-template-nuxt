#!/usr/bin/env node
/* test-power-centers-browser.js — בדיקת דפדפן חי לשכבת "100 מוקדי הכוח" (חבילה 038).
 * מאמת:
 *  1) העולם נטען ("מוכן"), אפס שגיאות JS ואפס תקלות תוספים.
 *  2) תוסף power-centers נטען עם 100 נקודות. ברחוב ומתחת ל-6 ק"מ: מצב עיר, רק מוקדי אשדוד שבתחום האריחים, לחיצה = כרטיס בלי טיסה; המתג מכבה.
 *  3) בעין הגדולה מעל 6 ק"מ הנקודות מוצגות צבועות עם תוויות, ולחיצה על נקודה בתוך תחום האריחים (עיריית אשדוד)
 *     פותחת כרטיס (שם, למה, מקור) וטסה אליה; לחיצה על נקודה מחוץ לתחום (נמל אילת) פותחת כרטיס בלי קריסה.
 *  4) במבט כדור הארץ (67-globe.js) הנקודות מוצגות מעל ישראל עם תוויות וללא שגיאות.
 */
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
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
  const candidates = [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
    '/tmp/pw/node_modules/playwright',
  ].filter(Boolean);
  for (const m of candidates) {
    try { return require(m); } catch (_) {}
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  const list = [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const p of list) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

(async () => {
  const rootDir = path.resolve(__dirname, '..');
  const { server, port } = await startServer(rootDir);
  // PC_URL = בדיקה מול שרת חי (למשל התצוגה המקדימה): PC_URL=https://…/index.html?auto&tier=low
  const url = process.env.PC_URL || `http://127.0.0.1:${port}/world/index.html?auto&tier=low`;
  let browser;
  let fails = 0;
  const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };

  try {
    browser = await chromium.launch({
      executablePath: findChrome(),
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 720 } });
    const page = await ctx.newPage();

    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
    page.on('console', m => {
      if (m.type() === 'error') {
        const txt = m.text();
        if (!/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|Failed to load resource.*404|net::ERR_FAILED|net::ERR_NAME_NOT_RESOLVED|ai\.esh27|accounts\.|api\.open-meteo/i.test(txt)) {
          consoleErrors.push(txt.slice(0, 220));
        }
      }
    });

    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.ready && YZW.world && YZW.world.stats && YZW.world.stats.startMs), null, { timeout: 60000 });
    await page.waitForFunction(() => !!(window.YZPowerCenters && YZPowerCenters.ready && YZPowerCenters.count === 100), null, { timeout: 20000 });
    ok(true, `העולם ושכבת 100 מוקדי הכוח מוכנים ב-${((Date.now() - t0) / 1000).toFixed(1)} ש׳`);

    const streetState = await page.evaluate(() => {
      const p = YZW.plugins().find(x => x.id === 'power-centers');
      return {
        pluginState: p && p.state,
        stats: YZPowerCenters.stats(),
        layerDisp: getComputedStyle(document.getElementById('yzPcLayer')).display,
      };
    });
    ok(streetState.pluginState === 'on', `תוסף power-centers פעיל (${streetState.pluginState})`);
    ok(streetState.stats.count === 100, `נטענו 100 מוקדי כוח (${streetState.stats.count})`);
    await page.waitForTimeout(400);
    const city = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const st = YZPowerCenters.stats();
      const vis = [...document.querySelectorAll('#yzPcLayer .pc-pin')].filter(e => e.style.display !== 'none');
      const ids = vis.map(e => Number(e.dataset.id));
      const cities = ids.map(id => (YZPowerCenters.features.find(f => f.id === id) || {}).city);
      const modeBefore = YZW.world.player.mode;
      if (vis[0]) vis[0].click();
      await sleep(250);
      const card = document.getElementById('card');
      const cardOpen = !!(card && card.style.display === 'block');
      const cardText = card ? card.textContent : '';
      const modeAfter = YZW.world.player.mode;
      const x = document.getElementById('yzPcX'); if (x) x.click();
      const tg = typeof YZPowerCenters.setCity === 'function';
      if (tg) YZPowerCenters.setCity(false);
      await sleep(250);
      const off = YZPowerCenters.stats();
      if (tg) YZPowerCenters.setCity(true);
      return { st, ids, cities, modeBefore, modeAfter, cardOpen, cardText, hasToggle: !!tg, off };
    });
    ok(city.st.visibleMode === 'city' && city.ids.length >= 1 && city.ids.length <= 10, `ברחוב: מצב עיר עם ${city.ids.length} מוקדים (${city.ids.join(',')})`);
    ok(city.cities.every(c => c === 'אשדוד'), `ברחוב בנקודת ההתחלה מוצגים רק מוקדי אשדוד הקרובים (${[...new Set(city.cities)].join(',')})`);
    ok(city.cardOpen && /אשדוד/.test(city.cardText) && city.modeAfter === city.modeBefore, `לחיצה ברחוב פותחת כרטיס ולא מחליפה מצב (${city.modeBefore}→${city.modeAfter})`);
    ok(city.hasToggle && city.off.visibleMode === null, 'המתג "מוקדי כוח קרובים גם ברחוב" מכבה את מצב העיר');

    // עין גדולה מתחת ל-6 ק"מ → מוסתר; מעל 6 ק"מ → מוצג
    const eyeLow = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      YZW.setMode('dev');
      await sleep(300);
      YZDev.D.dist = 3000;
      for (let i = 0; i < 60 && YZPowerCenters.stats().visibleMode !== 'city'; i++) await sleep(150);
      return YZPowerCenters.stats();
    });
    ok(eyeLow.visibleMode === 'city' && eyeLow.visibleCount <= 10, `בעין הגדולה ב-3 ק"מ: מצב עיר בלבד (visibleCount=${eyeLow.visibleCount})`);

    const eyeHigh = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      YZDev.D.dist = 45000;
      for (let i = 0; i < 80 && !(YZPowerCenters.stats().visibleMode === 'eye' && YZPowerCenters.stats().visibleCount >= 10); i++) await sleep(150);
      const st = YZPowerCenters.stats();
      // לחיצה על עיריית אשדוד (id=76, בתוך תחום האריחים)
      const pin76 = document.querySelector('#yzPcLayer .pc-pin[data-id="76"]');
      const pin76Visible = !!(pin76 && pin76.style.display !== 'none');
      if (pin76) pin76.click();
      for (let i = 0; i < 20 && !(YZDev.D && YZDev.D.fly); i++) await sleep(100);
      const card = document.getElementById('card');
      const cardOpen = !!(card && card.style.display === 'block');
      const cardText = card ? card.textContent : '';
      const hasFlyBtn = !!document.getElementById('yzPcFly');
      const flyActive = !!(YZDev.D && YZDev.D.fly);
      if (YZDev.D) YZDev.D.fly = null;
      // סגירה ולחיצה על נמל אילת (id=88, מחוץ לתחום האריחים)
      YZPowerCenters.selectById(88);
      await sleep(150);
      const eilatText = card ? card.textContent : '';
      const eilatHasFly = !!document.getElementById('yzPcFly');
      // הכיסוי הארצי (il/nat.json) מרחיב את bounds לכל הארץ, ולכן כפתור הטיסה תלוי בגבולות בפועל
      const Wd = YZW.world, e88 = YZPowerCenters.features.find(f => f.id === 88);
      const eilatSc = Wd && Wd.coords && Wd.coords.fromRealITM ? Wd.coords.fromRealITM(e88.itm_e, e88.itm_n) : null;
      const eilatIn = YZPowerCenters.core.inTileBounds(eilatSc, Wd && Wd.data && Wd.data.bounds);
      if (YZDev.D) YZDev.D.fly = null;
      const closeBtn = document.getElementById('yzPcX');
      if (closeBtn) closeBtn.click();
      return { st, pin76Visible, cardOpen, cardText, hasFlyBtn, flyActive, eilatText, eilatHasFly, eilatIn };
    });
    ok(eyeHigh.st.visibleMode === 'eye' && eyeHigh.st.visibleCount >= 10, `בעין הגדולה מעל 6 ק"מ מוצגים מוקדי כוח (${eyeHigh.st.visibleCount} נקודות, ${eyeHigh.st.labelCount} תוויות)`);
    ok(eyeHigh.pin76Visible, 'הנקודה "עיריית אשדוד" (76) גלויה ולחיצה בעין הגדולה');
    ok(eyeHigh.cardOpen && eyeHigh.cardText.includes('עיריית אשדוד') && eyeHigh.cardText.includes('פתיחת מקור'), 'לחיצה פותחת כרטיס עם שם, למה ומקור');
    ok(eyeHigh.hasFlyBtn && eyeHigh.flyActive, 'לחיצה על נקודה בתוך תחום האריחים מפעילה טיסה אליה');
    ok(eyeHigh.eilatText.includes('נמל אילת') && eyeHigh.eilatHasFly === eyeHigh.eilatIn, `כרטיס נמל אילת נפתח, וכפתור הטיסה תואם את גבולות האריחים (בתחום: ${eyeHigh.eilatIn})`);

    // מצב כדור הארץ (67-globe.js)
    const globeRes = await page.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      YZGlobe.enter();
      for (let i = 0; i < 40 && !(YZGlobe.S && YZGlobe.S.on && YZGlobe.S.built && !YZGlobe.S.busy); i++) await sleep(150);
      if (YZGlobe.S && YZGlobe.S.C) {
        YZGlobe.S.fly = null;
        YZGlobe.S.C.lat = 31.6;
        YZGlobe.S.C.lon = 34.9;
        YZGlobe.S.C.dist = 1800;
      }
      for (let i = 0; i < 80 && YZPowerCenters.stats().visibleMode !== 'globe'; i++) await sleep(150);
      await sleep(300);
      const st = YZPowerCenters.stats();
      const pin1 = document.querySelector('#yzPcLayer .pc-pin[data-id="1"]');
      const pin1Visible = !!(pin1 && pin1.style.display !== 'none');
      const Wd = YZW.world;
      const f1 = YZPowerCenters.features.find(f => f.id === 1);
      const sc1 = f1 && Wd && Wd.coords && Wd.coords.fromRealITM ? Wd.coords.fromRealITM(f1.itm_e, f1.itm_n) : null;
      const pin1InBounds = YZPowerCenters.core.inTileBounds(sc1, Wd && Wd.data && Wd.data.bounds);
      if (pin1) pin1.click();
      await sleep(150);
      const card = document.getElementById('card');
      const cardText = card ? card.textContent : '';
      const pin1Landing = !!(YZGlobe.S && YZGlobe.S.target);
      let globeLanding = pin1Landing;
      let landingTargetId = 1;
      if (!pin1InBounds) {
        // בארגז חול ללא כיסוי ארצי (il/nat.json) גבולות האריחים באשדוד בלבד — בודקים נחיתה אמיתית על עיריית אשדוד (id=76)
        const pin76 = document.querySelector('#yzPcLayer .pc-pin[data-id="76"]');
        if (pin76 && pin76.style.display !== 'none') pin76.click();
        else YZPowerCenters.selectById(76);
        await sleep(150);
        globeLanding = !!(YZGlobe.S && YZGlobe.S.target);
        landingTargetId = 76;
      }
      const faults = YZW.faults.slice();
      return { st, pin1Visible, pin1InBounds, pin1Landing, cardText, globeLanding, landingTargetId, faults };
    });
    ok(globeRes.st.visibleMode === 'globe' && globeRes.st.visibleCount >= 50, `במבט כדור/ישראל מוצגים מוקדי הכוח (${globeRes.st.visibleCount} נקודות, ${globeRes.st.labelCount} תוויות)`);
    ok(globeRes.pin1Visible && globeRes.cardText.includes('הכנסת'), 'לחיצה על "הכנסת" במבט כדור פותחת כרטיס תקין');
    ok(globeRes.pin1Landing === globeRes.pin1InBounds, `הכנסת במבט כדור תואמת לגבולות האריחים (בתחום: ${globeRes.pin1InBounds}, נחיתה: ${globeRes.pin1Landing})`);
    ok(globeRes.globeLanding, `לחיצה על מוקד בתוך התחום במבט כדור (id=${globeRes.landingTargetId}) מפעילה טיסה ונחיתה אליו`);
    ok(globeRes.faults.length === 0, `אפס תקלות תוספים (${globeRes.faults.length})`);
    ok(pageErrors.length === 0, `אפס שגיאות pageerror (${pageErrors.length})`);
    ok(consoleErrors.length === 0, `אפס שגיאות קונסול (${consoleErrors.length})`);

    if (pageErrors.length) console.error('pageErrors:', pageErrors);
    if (consoleErrors.length) console.error('consoleErrors:', consoleErrors);
    if (globeRes.faults.length) console.error('faults:', globeRes.faults);
  } finally {
    if (browser) await browser.close();
    if (server.closeAllConnections) server.closeAllConnections();
    server.close();
  }

  console.log(fails ? `\n${fails} כישלונות` : '\nמוכן — בדיקת הדפדפן החי עברה ללא שגיאות');
  process.exit(fails ? 1 : 0);
})();
