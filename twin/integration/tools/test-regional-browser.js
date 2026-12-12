#!/usr/bin/env node
/* מצב אזורי בדפדפן (360×800, swiftshader): node tools/test-regional-browser.js [base-url] [out-dir]
 *   base-url ברירת מחדל http://localhost:8941/world/index.html (שרת: python3 -m http.server 8941 --directory twin/integration)
 * בודק: מסך הטעינה מגיע ל"מוכן", אשדוד נטענת (79 אריחים, בניינים בסביבה), כפתור "🗺 אזורי" בעין הגדולה → מצב region עם קנבס משלו,
 * 47 אלף בניינים בקריאת ציור אחת, זום, "🏙 לעיר" → חזרה לעין הגדולה והקשר ה-WebGL השני משוחרר, כניסה שנייה מהמטמון,
 * התרחקות → כדור הארץ, ?region=0 → אין כפתור, בלי שגיאות JS. מודד זמן טעינה, זיכרון JS, קריאות ציור ומשולשים, ומצלם.
 */
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const base = process.argv[2] || 'http://localhost:8941/world/index.html';
const out = process.argv[3] || path.join(require('os').tmpdir(), 'shots-regional');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const page = async (q, sf = 1) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: sf });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|ERR_CONNECTION|net::ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    const t0 = Date.now(); await p.goto(base + q, { timeout: 120000 });
    await p.waitForFunction(() => /מוכן/.test(document.body.innerText) || (window.YZW && YZW.world.stats.startMs), null, { timeout: 120000 });
    const tReady = Date.now() - t0;
    await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && YZW.ready, null, { timeout: 120000 });
    return { p, ctx, errs, tReady, tStart: Date.now() - t0 };
  };
  const mem = p => p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null);

  // ---------- 1. עולם רגיל + מצב אזורי
  const A = await page('?nat=0&auto', 2);
  ok(A.tReady < 120000, `מסך הטעינה הגיע ל"מוכן" אחרי ${(A.tReady / 1000).toFixed(1)} ש' (עולם מוכן ${(A.tStart / 1000).toFixed(1)} ש')`);
  const p = A.p; await p.waitForTimeout(3000);
  const w0 = await p.evaluate(() => { const W = YZW.world; return { slug: W.data.W.manifest.slug, tiles: W.data.W.manifest.tiles.length, loaded: [...W.data.tiles.values()].filter(t => t.blds && t.blds.length).length, blds: [...W.data.tiles.values()].reduce((a, t) => a + (t.blds ? t.blds.length : 0), 0) }; });
  const m0 = await mem(p);
  ok(w0.slug === 'ashdod' && w0.tiles === 79 && w0.loaded > 0 && w0.blds > 100, `אשדוד נטענת: ${w0.tiles} אריחים במניפסט, ${w0.loaded} טעונים, ${w0.blds} בניינים; זיכרון JS ${m0} MB`);
  ok(await p.evaluate(() => YZW.plugins().some(x => x.id === 'region' && x.state !== 'error')), 'התוסף region רשום ותקין');
  await p.evaluate(() => YZW.setMode('dev')); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => { const e = document.getElementById('yzRegB'); return !!e && getComputedStyle(e).display !== 'none' && /אזורי/.test(e.textContent); }), 'כפתור "🗺 אזורי" גלוי בעין הגדולה');
  await p.screenshot({ path: path.join(out, '1-dev-with-button.png') });
  const tE = Date.now(); await p.tap('#yzRegB');
  await p.waitForFunction(() => window.YZRegion && YZRegion.S.on && YZRegion.S.built, null, { timeout: 60000 });
  const tBuilt = Date.now() - tE; await p.waitForTimeout(2600);
  const r1 = await p.evaluate(() => Object.assign(YZRegion.stats(), { mode: YZW.mode(), cv: !!document.getElementById('yzRegCv'), labels: YZRegion.S.labels.length, info: document.getElementById('yzRegInfo').innerText, btn: document.getElementById('yzRegB').textContent, paused: YZW.paused }));
  const m1 = await mem(p);
  ok(r1.mode === 'region' && r1.cv && r1.paused, `מצב region פעיל, קנבס משלו, העולם מושהה (כניסה ${tBuilt} ms: טעינה ${r1.loadMs} ms, בנייה ${r1.buildMs} ms)`);
  ok(r1.nb > 40000 && r1.calls <= 30 && r1.frames > 3, `${r1.nb} בניינים · ${r1.calls} קריאות ציור · ${Math.round(r1.tris / 1000)}k משולשים · ${r1.frames} פריימים · מרקם ${r1.texPx}; זיכרון JS ${m1} MB (+${m1 - m0})`);
  ok(r1.labels >= 15 && /בניינים/.test(r1.info) && /OpenStreetMap/.test(r1.info) && r1.btn.includes('לעיר'), `תוויות ${r1.labels}, לוח מידע עם ייחוס, כפתור "🏙 לעיר"`);
  await p.screenshot({ path: path.join(out, '2-region-overview.png') });
  // זום פנימה עם ＋ (לא מתחת לסף) → צילום קרוב על אשקלון
  await p.evaluate(() => { const S = YZRegion.S, l = S.cache.m.labels.find(x => x.name === 'אשקלון'); S.fly = null; S.C.x = l.x - S.ctr[0]; S.C.z = -(l.y - S.ctr[1]); S.C.d = 9000; });
  await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, '3-region-ashkelon.png') });
  const d0 = await p.evaluate(() => YZRegion.S.C.d); await p.tap('#yzRegZ button:nth-child(2)'); await p.waitForTimeout(300);
  ok(await p.evaluate(d => YZRegion.S.C.d > d * 1.4, d0), 'כפתור התרחקות משנה את המרחק');
  // 🏙 לעיר
  await p.tap('#yzRegB'); await p.waitForFunction(() => YZW.mode() === 'dev' && !document.getElementById('yzRegCv'), null, { timeout: 15000 }); await p.waitForTimeout(1500);
  const r2 = await p.evaluate(() => ({ mode: YZW.mode(), built: YZRegion.S.built, R: !!YZRegion.S.R, paused: YZW.paused, cached: !!YZRegion.S.cache }));
  ok(r2.mode === 'dev' && !r2.built && !r2.R && !r2.paused && r2.cached, '"🏙 לעיר": חזרה לעין הגדולה, הסצנה והקשר השני שוחררו, הנתונים במטמון');
  await p.screenshot({ path: path.join(out, '4-back-to-city.png') });
  // כניסה שנייה (מטמון) דרך setMode ישיר, ואז התרחקות מעבר לסף → כדור
  const tE2 = Date.now(); await p.evaluate(() => YZW.setMode('region')); await p.waitForFunction(() => YZRegion.S.built, null, { timeout: 20000 });
  ok(true, `כניסה שנייה מהמטמון: ${Date.now() - tE2} ms`);
  await p.waitForTimeout(2200);
  await p.evaluate(() => { YZRegion.S.fly = null; YZRegion.S.C.d = 150000; }); await p.tap('#yzRegZ button:nth-child(2)');
  await p.waitForFunction(() => YZW.mode() === 'globe', null, { timeout: 15000 }).catch(() => {});
  ok(await p.evaluate(() => YZW.mode() === 'globe' && !document.getElementById('yzRegCv')), 'התרחקות מעבר ל-160 ק"מ → כדור הארץ (והקנבס האזורי הוסר)');
  await p.waitForTimeout(3500); await p.screenshot({ path: path.join(out, '5-globe-from-region.png') });
  await p.evaluate(() => YZGlobe.back()); await p.waitForFunction(() => YZW.mode() === 'dev', null, { timeout: 20000 }).catch(() => {});
  ok(await p.evaluate(() => YZW.mode() === 'dev'), 'מהכדור חזרה לעיר');
  // הקשה על אשדוד במפה האזורית → נחיתה שם
  await p.evaluate(() => YZW.setMode('region')); await p.waitForFunction(() => YZRegion.S.built, null, { timeout: 20000 }); await p.waitForTimeout(2200);
  const tap = await p.evaluate(() => { const S = YZRegion.S, l = S.cache.m.labels.find(x => x.name === 'אשדוד'); S.fly = null; S.C.x = l.x - S.ctr[0]; S.C.z = -(l.y - S.ctr[1]); S.C.d = 12000; return true; });
  await p.waitForTimeout(400); await p.tap('#yzRegCv', { position: { x: 180, y: 400 } });
  await p.waitForFunction(() => YZW.mode() === 'dev', null, { timeout: 15000 }).catch(() => {});
  const r3 = await p.evaluate(() => { const it = YZW.world.coords.toITM(YZDev.D.tx, YZDev.D.tz), l = (YZRegion.S.cache.m.labels.find(x => x.name === 'אשדוד')); return { mode: YZW.mode(), dE: Math.round(it.E - l.x), dN: Math.round(it.N - l.y) }; });
  ok(tap && r3.mode === 'dev' && Math.hypot(r3.dE, r3.dN) < 2500, `הקשה על אשדוד → נחיתה בעין הגדולה ${Math.round(Math.hypot(r3.dE, r3.dN))} מ' מהתווית`);
  await p.waitForTimeout(2500);
  const w1 = await p.evaluate(() => [...YZW.world.data.tiles.values()].reduce((a, t) => a + (t.blds ? t.blds.length : 0), 0));
  ok(w1 > 100, `אשדוד עדיין טעונה אחרי המעברים (${w1} בניינים)`);
  ok(A.errs.length === 0, 'בלי שגיאות JS' + (A.errs.length ? ': ' + A.errs.slice(0, 5).join(' | ') : ''));
  await A.ctx.close();

  // ---------- 2. ?region=0 → המודול כבוי
  const B = await page('?nat=0&auto&region=0');
  await B.p.evaluate(() => YZW.setMode('dev')); await B.p.waitForTimeout(800);
  ok(await B.p.evaluate(() => !document.getElementById('yzRegB') && !YZW.plugins().some(x => x.id === 'region')), '?region=0: אין כפתור ואין תוסף');
  ok(B.errs.length === 0, '?region=0 בלי שגיאות JS' + (B.errs.length ? ': ' + B.errs.slice(0, 3).join(' | ') : ''));
  await B.ctx.close();

  // ---------- 3. ?region=1 → נפתח ישר במצב האזורי (לצילומים)
  const C = await page('?nat=0&auto&region=1');
  await C.p.waitForFunction(() => window.YZRegion && YZRegion.S.built, null, { timeout: 60000 }).catch(() => {});
  ok(await C.p.evaluate(() => YZW.mode() === 'region' && YZRegion.S.built), '?region=1 נפתח במצב האזורי');
  ok(C.errs.length === 0, '?region=1 בלי שגיאות JS' + (C.errs.length ? ': ' + C.errs.slice(0, 3).join(' | ') : ''));
  await C.ctx.close();
  await b.close();
  console.log(fail ? `✗ ${fail} נכשלו` : '✓ מצב אזורי בדפדפן: הכול עבר', '· צילומים:', out);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
