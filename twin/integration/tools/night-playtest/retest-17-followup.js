// Surgical follow-up for items #3 (spaceship 5km), #13 (HUD CSS clip cause), #16 (zoomed-out globe drag), #17 (real click on tree trunk)
'use strict';
const fs = require('fs');
const path = require('path');

const LIVE_URL = 'https://raw.githack.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/index.html';
const SHOTS_DIR = path.join(__dirname, 'shots', 'retest17-live');

const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');

async function openLivePage(page, url) {
  await page.goto(url, { timeout: 120000, waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const noticeBtn = await page.$('button.url-action-button');
  if (noticeBtn) {
    await Promise.all([
      page.waitForNavigation({ timeout: 120000, waitUntil: 'domcontentloaded' }).catch(() => {}),
      noticeBtn.click(),
    ]);
  }
  await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
}

async function sampleFrameStats(page, savePath) {
  const buf = await page.screenshot({ type: 'jpeg', quality: 65 });
  if (savePath) fs.writeFileSync(savePath, buf);
  const dataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
  return await page.evaluate(url => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const tmp = document.createElement('canvas'); tmp.width = 64; tmp.height = 64;
      const ctx = tmp.getContext('2d'); ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(0, 0, 64, 64).data; const n = 64 * 64;
      let dark = 0; const buckets = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r < 18 && g < 18 && b < 18) dark++;
        const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      let maxB = 0; for (const v of buckets.values()) if (v > maxB) maxB = v;
      resolve({ darkPct: +(dark * 100 / n).toFixed(1), uniformPct: +(maxB * 100 / n).toFixed(1), colors: buckets.size });
    };
    img.src = url;
  }), dataUrl);
}

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 638, height: 608 }, hasTouch: true, isMobile: false });
    const page = await ctx.newPage();
    await openLivePage(page, LIVE_URL + '?auto&nointro');
    await page.waitForTimeout(3500);

    // Dismiss hint toast if present so HUD & tree are completely unobstructed
    await page.evaluate(() => {
      const n = document.querySelector('#yzNot, .toast, #hint');
      if (n) n.style.display = 'none';
    });
    await page.waitForTimeout(400);

    // === #13: Exact CSS diagnosis of #yzHUDp .c clipping ===
    const f13 = await page.evaluate(() => {
      const hp = document.getElementById('yzHUDp');
      const items = hp ? Array.from(hp.children).map(el => {
        const cs = getComputedStyle(el);
        return {
          cls: el.className,
          txt: (el.textContent || '').trim().slice(0, 60),
          ch: el.clientHeight, sh: el.scrollHeight,
          h: cs.height, maxH: cs.maxHeight, lh: cs.lineHeight, fs: cs.fontSize,
          pad: cs.padding, ov: cs.overflow, ws: cs.whiteSpace,
        };
      }) : [];
      // Find matching stylesheet rules for yzHUDp
      const rules = [];
      for (const s of document.styleSheets) {
        try {
          for (const r of s.cssRules) {
            if (r.cssText && /yzHUDp/.test(r.cssText)) rules.push(r.cssText.slice(0, 220));
          }
        } catch (e) {}
      }
      return { items, rules };
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'shot_13_ticker_hud.jpg'), type: 'jpeg', quality: 65 });
    console.log('F13:', JSON.stringify(f13, null, 2));

    // === #17: Real click on the giant tree trunk in front of building at startup ===
    // Check tree trunk click at (295, 290) and building click at (80, 290)
    await page.mouse.click(295, 290);
    await page.waitForTimeout(700);
    const cardAfterTreeClick = await page.evaluate(() => {
      const c = document.getElementById('card') || document.getElementById('bcard') || document.querySelector('.card.on, #info.on, [id*="card" i]');
      const vis = c ? (getComputedStyle(c).display !== 'none' && getComputedStyle(c).visibility !== 'hidden' && c.getBoundingClientRect().height > 20) : false;
      return { cardId: c ? c.id : null, vis, txt: c ? (c.innerText || '').trim().slice(0, 100) : '' };
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'shot_17_tree_click.jpg'), type: 'jpeg', quality: 65 });
    // Now verify clicking directly on the building on the left DOES open the card (control test)
    await page.mouse.click(80, 300);
    await page.waitForTimeout(700);
    const cardAfterBldClick = await page.evaluate(() => {
      const c = document.getElementById('card') || document.getElementById('bcard') || document.querySelector('.card.on, #info.on, [id*="card" i]');
      const vis = c ? (getComputedStyle(c).display !== 'none' && getComputedStyle(c).visibility !== 'hidden' && c.getBoundingClientRect().height > 20) : false;
      return { cardId: c ? c.id : null, vis, txt: c ? (c.innerText || '').trim().slice(0, 100) : '' };
    });
    console.log('F17:', JSON.stringify({ cardAfterTreeClick, cardAfterBldClick }));
    // Close card if open
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    // === #16: Zoomed-out globe + drag ===
    await page.evaluate(() => { if (window.YZGlobe) YZGlobe.enter(); else YZW.setMode('globe'); });
    await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats && YZGlobe.stats().on, null, { timeout: 25000 });
    await page.waitForTimeout(800);
    // Click '-' zoom-out button 4 times to see full Earth + Israel label
    for (let i = 0; i < 4; i++) {
      const minus = await page.$('button:has-text("-")');
      if (minus) { await minus.click(); await page.waitForTimeout(350); }
    }
    await page.waitForTimeout(600);
    // Drag globe
    await page.mouse.move(319, 304); await page.mouse.down();
    await page.mouse.move(380, 280, { steps: 10 }); await page.mouse.up();
    await page.waitForTimeout(900);
    const f16 = await page.evaluate(() => {
      const labels = window.YZGlobe && YZGlobe.S && YZGlobe.S.labels ? YZGlobe.S.labels.map(s => ({ vis: s.visible, name: s.name || '' })) : [];
      const hud = (document.body.innerText.match(/גובה\s+[\d,]+\s+ק״מ/) || [''])[0];
      return { labels, hud };
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'shot_16_globe_drag.jpg'), type: 'jpeg', quality: 65 });
    console.log('F16:', JSON.stringify(f16));
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(800);

    // === #3: Spaceship at 5 km altitude ===
    await page.waitForFunction(() => (YZW.plugins().find(p => p.id === 'aviation') || {}).state === 'on', null, { timeout: 25000 });
    await page.evaluate(() => YZW.setMode('spaceship', true));
    await page.waitForFunction(() => YZW.mode() === 'spaceship', null, { timeout: 15000 });
    await page.waitForTimeout(800);
    // Inspect joystick element & climb using touch/pointer drag on #pad/#joy + Space throttle
    const joyInfo = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('[id*="j" i], [class*="joy" i], [id*="pad" i], [id*="stick" i]'));
      return els.map(e => ({ id: e.id, cls: e.className, r: e.getBoundingClientRect().toJSON() })).filter(x => x.r.width > 30);
    });
    console.log('Joy elements:', JSON.stringify(joyInfo));
    // Hold Space (full throttle) and pull joystick down via PointerEvent/Touch on joystick element to pitch nose UP and climb past 3-5km
    const j = joyInfo.find(x => x.r.left < 200 && x.r.top > 350) || joyInfo[0];
    await page.keyboard.down('Space');
    if (j) {
      const cx = j.r.left + j.r.width / 2, cy = j.r.top + j.r.height / 2;
      await page.evaluate(({ id, cx, cy }) => {
        const el = document.getElementById(id) || document.elementFromPoint(cx, cy);
        if (!el) return;
        el.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, pointerId: 1, bubbles: true }));
        el.dispatchEvent(new PointerEvent('pointermove', { clientX: cx, clientY: cy + 50, pointerId: 1, bubbles: true }));
      }, { id: j.id, cx, cy });
      // Wait up to 16s for altitude >= 4500m
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(1000);
        const y = await page.evaluate(() => +YZW.world.player.pos.y.toFixed(0));
        if (i % 3 === 0 || y >= 4500) console.log('  climb t+' + (i + 1) + 's alt=' + y + 'm');
        if (y >= 4500) break;
      }
      await page.evaluate(({ id, cx, cy }) => {
        const el = document.getElementById(id) || document.elementFromPoint(cx, cy);
        if (el) el.dispatchEvent(new PointerEvent('pointerup', { clientX: cx, clientY: cy + 50, pointerId: 1, bubbles: true }));
      }, { id: j.id, cx, cy });
    }
    await page.keyboard.up('Space');
    // Now pitch slightly downward (KeyW for 1.5s) to look at the ground below, as in original finding #3
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1200);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(500);
    const f3 = await page.evaluate(() => ({
      alt: +YZW.world.player.pos.y.toFixed(1),
      altHud: ((document.getElementById('hAlt') || {}).textContent || '') + ' ' + ((document.getElementById('hAltU') || {}).textContent || ''),
      calls: YZW.world.stats.calls,
      tris: YZW.world.stats.tris,
      diag: YZW.diag ? YZW.diag() : '',
    }));
    const f3Frame = await sampleFrameStats(page, path.join(SHOTS_DIR, 'shot_03_spaceship_altitude.jpg'));
    console.log('F3:', JSON.stringify({ ...f3, f3Frame }));
  } finally {
    await browser.close().catch(() => {});
  }
})().catch(e => { console.error('FATAL:', e); process.exit(2); });
