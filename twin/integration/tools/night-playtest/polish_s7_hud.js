'use strict';
// Stage 7 (POLISH): בדיקת ליטוש HUD/UI — ללא טקסט חתוך (אופקי/אנכי), RTL תקין, בלעדיות פאנלים, טלפון 360x800, לרוחב 844x390, טאבלט 768x1024, יום ולילה.
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S7_HUD.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const VIEWPORTS = [
  { label: 'phone_360x800', width: 360, height: 800 },
  { label: 'landscape_844x390', width: 844, height: 390 },
  { label: 'tablet_768x1024', width: 768, height: 1024 },
];

(async () => {
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const findings = [];
  const report = {};

  try {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
      page.on('console', m => {
        if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errs.push('CONSOLE: ' + m.text());
      });

      await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 35000 });
      await page.waitForTimeout(1800);

      // Audit day & night HUD geometry, clipped text, RTL, overlaps
      const vpRes = {};
      for (const preset of ['noon', 'night']) {
        await page.evaluate(pr => YZW.setTime({ preset: pr }), preset);
        await page.waitForTimeout(350);

        const audit = await page.evaluate(() => {
          const docDir = document.documentElement.dir || getComputedStyle(document.documentElement).direction;
          const vw = innerWidth, vh = innerHeight;
          const clipped = [];
          const offscreen = [];
          const pills = [];
          const selectors = ['#top button', '#hud', '#yzHUDp > *', '#yzEye', '#yzBadge > *', '#yzMp', '#yzWanted', '#yzw-version-badge', '#yzw-spacex-a27-pill'];
          for (const sel of selectors) {
            document.querySelectorAll(sel).forEach(el => {
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
              const r = el.getBoundingClientRect();
              if (r.width < 2 || r.height < 2) return;
              const info = {
                id: el.id || el.className || sel,
                text: (el.textContent || '').trim().slice(0, 48),
                x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
                r: Math.round(r.right), b: Math.round(r.bottom),
                sw: el.scrollWidth, cw: el.clientWidth,
                sh: el.scrollHeight, ch: el.clientHeight,
                ovX: cs.overflowX, ovY: cs.overflowY,
              };
              pills.push(info);
              // Vertical text clipping: flag any pill too short for 1 line (<21px) or single-line overflow
              const isCollapsedDrawer = el.classList.contains('c') && el.scrollHeight > 60;
              if (cs.overflowY === 'hidden' && ((isCollapsedDrawer && el.clientHeight < 21) || (!isCollapsedDrawer && el.scrollHeight > el.clientHeight + 3))) {
                clipped.push({ axis: 'y', ...info });
              }
              // Horizontal overflow clipping WITHOUT ellipsis when text overflows significantly
              if (el.scrollWidth > el.clientWidth + 4 && cs.overflowX === 'hidden' && cs.textOverflow !== 'ellipsis') {
                clipped.push({ axis: 'x', ...info });
              }
              if (r.right > vw + 3 || r.left < -3 || r.bottom > vh + 3 || r.top < -3) {
                offscreen.push(info);
              }
            });
          }
          // Check overlaps among primary top-level floating HUD elements (excluding children of same container)
          const overlaps = [];
          const topEls = ['#top', '#mm', '#hud', '#yzHUDp', '#yzEye', '#yzw-version-badge', '#yzw-spacex-a27-pill']
            .map(s => document.querySelector(s))
            .filter(el => el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden')
            .map(el => ({ id: el.id, r: el.getBoundingClientRect() }))
            .filter(o => o.r.width > 4 && o.r.height > 4);
          for (let i = 0; i < topEls.length; i++) {
            for (let j = i + 1; j < topEls.length; j++) {
              const a = topEls[i].r, b = topEls[j].r;
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 4 && oy > 4) {
                overlaps.push({ a: topEls[i].id, b: topEls[j].id, ox: Math.round(ox), oy: Math.round(oy) });
              }
            }
          }
          return { docDir, vw, vh, clipped, offscreen, overlaps, pillCount: pills.length };
        });

        vpRes[preset] = audit;
        if (audit.docDir !== 'rtl') findings.push({ vp: vp.label, preset, issue: 'NOT_RTL', docDir: audit.docDir });
        for (const c of audit.clipped) findings.push({ vp: vp.label, preset, issue: 'CLIPPED_TEXT_' + c.axis.toUpperCase(), c });
        for (const o of audit.offscreen) findings.push({ vp: vp.label, preset, issue: 'OFFSCREEN_HUD', o });
        for (const ov of audit.overlaps) findings.push({ vp: vp.label, preset, issue: 'HUD_OVERLAP', ov });

        if (vp.label === 'phone_360x800' || (vp.label === 'tablet_768x1024' && preset === 'noon')) {
          await page.screenshot({ path: path.join(SHOTS_DIR, `s7_${vp.label}_${preset}.jpg`), type: 'jpeg', quality: 65 });
        }
      }

      // Panel exclusivity test: open each major panel in sequence and confirm ONLY 1 is visible at a time
      const panelSeq = [
        { name: 'menu', open: () => document.getElementById('bMenu')?.click() },
        { name: 'sheet_modes', open: () => YZW.openSheet('modes') },
        { name: 'sheet_settings', open: () => YZW.openSheet('settings') },
        { name: 'env', open: () => window.__yzGameEnv && window.__yzGameEnv() },
        { name: 'mine', open: () => document.getElementById('bMine')?.click() },
        { name: 'more', open: () => document.getElementById('yzMoreB')?.click() },
        { name: 'acct', open: () => window.YZAcct && YZAcct.open && YZAcct.open() },
      ];
      const exclFails = [];
      for (const step of panelSeq) {
        await page.evaluate(fnStr => { eval(fnStr)(); }, step.open.toString());
        await page.waitForTimeout(180);
        const vis = await page.evaluate(() => {
          const check = [];
          const isVis = id => {
            const e = document.getElementById(id);
            if (!e) return false;
            const cs = getComputedStyle(e);
            if (cs.display === 'none' || cs.visibility === 'hidden' || e.hidden) return false;
            return e.getBoundingClientRect().height > 10;
          };
          for (const id of ['menu', 'env', 'mine', 'yzSheet', 'yzw-version-panel', 'yzw-spacex-a27-drawer']) if (isVis(id)) check.push(id);
          const mr = document.getElementById('yzMore'); if (mr && mr.classList.contains('open')) check.push('yzMore');
          const ac = document.getElementById('yzAcctP'); if (ac && !ac.hidden && getComputedStyle(ac).display !== 'none') check.push('yzAcctP');
          const mp = document.getElementById('yzMpP'); if (mp && !mp.hidden && getComputedStyle(mp).display !== 'none') check.push('yzMpP');
          return check;
        });
        if (vis.length > 1) exclFails.push({ after: step.name, visible: vis });
      }
      if (exclFails.length) findings.push({ vp: vp.label, issue: 'PANEL_EXCLUSIVITY_FAIL', exclFails });

      const faults = await page.evaluate(() => YZW.faults.slice());
      if (faults.length || errs.length) findings.push({ vp: vp.label, issue: 'ERRORS', faults, errs });
      report[vp.label] = { ...vpRes, exclFails, faults: faults.length, errs: errs.length };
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
