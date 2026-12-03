'use strict';
// Stage 6 (POLISH): בדיקת מצב השוואה וחיבורי סורק — פריסה לאורך (360x800, 412x915) ולרוחב (844x390), ומסלולי סירוב הרשאות (מצלמה/GPS/מצפן).
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S6_COMPARE.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

(async () => {
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const findings = [];
  const report = {};

  try {
    // 1. Permissions-denied paths + Portrait (360x800) & Landscape (844x390)
    for (const vp of [
      { label: 'portrait_360x800', width: 360, height: 800 },
      { label: 'landscape_844x390', width: 844, height: 390 },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errs.push('CONSOLE: ' + m.text()); });

      // Inject mocked permission-denied APIs BEFORE page scripts run
      await page.addInitScript(() => {
        // 1) Camera NotAllowedError
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: {
            getUserMedia: () => Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })),
          },
        });
        // 2) Geolocation PERMISSION_DENIED (code: 1)
        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          value: {
            watchPosition: (_ok, err) => { setTimeout(() => err && err({ code: 1, message: 'User denied Geolocation' }), 30); return 1; },
            clearWatch: () => {},
          },
        });
        // 3) DeviceOrientationEvent.requestPermission -> 'denied'
        if (window.DeviceOrientationEvent) {
          window.DeviceOrientationEvent.requestPermission = () => Promise.resolve('denied');
        }
      });

      await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZCompare, null, { timeout: 35000 });
      await page.waitForTimeout(500);

      // Wait for compare mode to be available & enter compare mode
      await page.waitForFunction(() => YZW.modes().some(m => m.id === 'compare' && m.available), null, { timeout: 25000 });
      await page.evaluate(() => YZW.setMode('compare', true));
      await page.waitForSelector('#yzCmp', { state: 'visible', timeout: 10000 });
      await page.waitForTimeout(700);

      // Click orientation button if visible to exercise denied branch
      const oriVis = await page.evaluate(() => {
        const b = document.getElementById('yzCmpOri');
        return !!(b && getComputedStyle(b).display !== 'none');
      });
      if (oriVis) {
        await page.click('#yzCmpOri');
        await page.waitForTimeout(300);
      }

      // Open settings panel & check no overlap with top bar or off-screen clipping
      await page.click('#yzCmpSetB');
      await page.waitForTimeout(300);

      const layout = await page.evaluate(() => {
        const rect = id => {
          const el = document.getElementById(id);
          if (!el || getComputedStyle(el).display === 'none') return null;
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) };
        };
        const top = rect('yzCmpTop'), bot = rect('yzCmpBot'), set = rect('yzCmpSet'), note = rect('yzCmpNote'), acc = rect('yzCmpAcc'), rd = rect('yzCmpRd');
        const msgTxt = (document.getElementById('yzCmpMsg')?.textContent || '').trim();
        const accTxt = (document.getElementById('yzCmpAcc')?.textContent || '').trim();
        const st = YZCompare.state ? YZCompare.state() : null;
        const overlap = (a, b) => !!(a && b && a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y);
        return {
          vw: innerWidth, vh: innerHeight,
          top, bot, set, note, acc, rd,
          msgTxt, accTxt, st,
          setOverlapsTop: overlap(top, set),
          noteOverlapsTop: overlap(top, note),
          setOffscreen: !!(set && (set.b > innerHeight + 4 || set.x < -2 || set.r > innerWidth + 2)),
          topOffscreen: !!(top && (top.x < -2 || top.r > innerWidth + 2)),
          botOffscreen: !!(bot && (bot.b > innerHeight + 2 || bot.x < -2 || bot.r > innerWidth + 2)),
        };
      });

      await page.screenshot({ path: path.join(SHOTS_DIR, `s6_cmp_${vp.label}.jpg`), type: 'jpeg', quality: 65 });

      if (!layout.msgTxt.includes('אין הרשאה למצלמה')) {
        findings.push({ vp: vp.label, issue: 'CAM_DENIED_MSG_MISSING', msgTxt: layout.msgTxt });
      }
      if (!layout.accTxt.includes('אין הרשאת מיקום')) {
        findings.push({ vp: vp.label, issue: 'GPS_DENIED_NOT_SHOWN', accTxt: layout.accTxt, st: layout.st });
      }
      if (layout.setOverlapsTop) findings.push({ vp: vp.label, issue: 'SETTINGS_OVERLAPS_TOP', top: layout.top, set: layout.set });
      if (layout.noteOverlapsTop) findings.push({ vp: vp.label, issue: 'NOTE_OVERLAPS_TOP', top: layout.top, note: layout.note });
      if (layout.setOffscreen) findings.push({ vp: vp.label, issue: 'SETTINGS_OFFSCREEN', set: layout.set, vh: layout.vh });
      if (layout.topOffscreen || layout.botOffscreen) findings.push({ vp: vp.label, issue: 'BAR_OFFSCREEN', top: layout.top, bot: layout.bot });

      // Close settings, dismiss note, exit compare
      await page.click('#yzCmpSetX');
      await page.waitForTimeout(150);
      if (layout.note) await page.click('#yzCmpNoteX');
      await page.click('#yzCmpX');
      await page.waitForTimeout(400);

      const afterExit = await page.evaluate(() => ({
        cmpEl: !!document.getElementById('yzCmp'),
        hasBodyCls: document.body.classList.contains('yz-cmp'),
        mode: YZW.mode(),
        faults: YZW.faults.slice(),
      }));
      if (afterExit.cmpEl || afterExit.hasBodyCls || afterExit.mode !== 'walk') {
        findings.push({ vp: vp.label, issue: 'EXIT_INCOMPLETE', afterExit });
      }
      if (afterExit.faults.length || errs.length) {
        findings.push({ vp: vp.label, issue: 'ERRORS', faults: afterExit.faults, errs });
      }
      report[vp.label] = { layout, afterExit: { ...afterExit, faults: afterExit.faults.length }, errs: errs.length };
      await ctx.close();
    }

    const out = { ts: new Date().toISOString(), findingsCount: findings.length, report, findings };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ findingsCount: findings.length, findings }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
