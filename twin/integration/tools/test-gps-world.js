// נעילת GPS בכניסה לעולם החי (GPS מדומה): node integration/tools/test-gps-world.js [url]
// ① זרם קריאות שמתייצב ליד הארז → נכנסים שם, "ננעל", עם הדיוק שהטלפון דיווח · ② מיקום מחוץ לאזור → נקודת ברירת המחדל · ③ בלי הרשאה → העולם עולה כרגיל
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
const ITM = require('../world/js/itm.js');
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?nat=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const T = { E: 164751 + 40, N: 634164 }, real = ITM.sampleToItm(T.E, T.N), g = ITM.itmToWgs84(real.E, real.N);   // 40 מ' מזרחה מנקודת הפתיחה, במסגרת הדגימה
  const mLat = 1 / 110900, mLon = 1 / (111320 * Math.cos(g.lat * Math.PI / 180));
  const run = async (name, opts, feed) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true }, opts));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const t0 = Date.now(); let stop = false;
    const feeder = feed ? (async () => { for (let i = 0; !stop; i++) { await ctx.setGeolocation(feed(i)).catch(() => {}); await new Promise(r => setTimeout(r, 400)); } })() : null;
    await p.goto(base + '&auto&gps=1', { timeout: 120000 }); await p.waitForFunction(() => window.G27 && G27.S && G27.S.started, null, { timeout: 180000 });
    await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 }); await p.waitForTimeout(1500);   // אחרי שהמארח סיים את ההצבה שלו
    stop = true; if (feeder) await feeder;
    const r = await p.evaluate(() => { const S = G27.S, W = G27.W; return { E: S.p.x + W.OX, N: W.OY - S.p.z, y: S.p.y - Math.max(W.H(S.p.x, S.p.z), 0), inB: !!W.buildingAt(S.p.x, S.p.z), gps: G27.gps(), msg: (document.getElementById('lmsg') || {}).textContent }; });
    r.secs = (Date.now() - t0) / 1000; r.errs = errs; await ctx.close(); return r;
  };
  // ① קריאה ראשונה גסה (±35, 25 מ' הצידה), ואז ±4 עם רעד של עד מטר
  { const r = await run('lock', { geolocation: { latitude: g.lat + 25 * mLat, longitude: g.lon, accuracy: 35 }, permissions: ['geolocation'] },
      i => i < 2 ? { latitude: g.lat + 25 * mLat, longitude: g.lon, accuracy: 35 } : { latitude: g.lat + ((i % 3) - 1) * 0.7 * mLat, longitude: g.lon + ((i % 2) - 0.5) * 0.8 * mLon, accuracy: 4 });
    const d = Math.hypot(r.E - T.E, r.N - T.N);
    ok(r.gps && r.gps.how === 'ננעל' && r.gps.acc === 4, `ננעל על זרם קריאות שמתייצב (${r.gps ? r.gps.how + ', ±' + r.gps.acc : 'בלי GPS'})`);
    ok(d < 6 && !r.inB && Math.abs(r.y) < 0.5, `נכנס ${d.toFixed(1)} מ' מהמיקום האמיתי (הקריאה הגסה, 25 מ' משם, לא משכה); מחוץ לבניין, ${r.y.toFixed(2)} מ' מעל הקרקע`);
    ok(r.errs.length === 0, 'אין שגיאות JS' + (r.errs.length ? ': ' + r.errs[0] : '')); console.log(`     זמן עד כניסה (כולל טעינה, SwiftShader): ${r.secs.toFixed(0)} ש'`); }
  // ② תל אביב – מחוץ לאזור
  { const tv = { latitude: 32.0853, longitude: 34.7818, accuracy: 4 }, r = await run('out', { geolocation: tv, permissions: ['geolocation'] }, i => Object.assign({}, tv, { latitude: tv.latitude + (i % 2) * 0.3 * mLat }));
    const d = Math.hypot(r.E - 164751, r.N - 634164);
    ok(d < 30 && !r.gps, `מחוץ לאזור הנתונים → נקודת ברירת המחדל (${d.toFixed(1)} מ' ממנה)`); ok(r.errs.length === 0, 'אין שגיאות JS'); }
  // ③ בלי הרשאה – העולם עולה כרגיל, בלי להיתקע במסך הטעינה
  { const r = await run('denied', { permissions: [] }, null); const d = Math.hypot(r.E - 164751, r.N - 634164);
    ok(d < 30 && !r.gps && r.secs < 170, `בלי הרשאת מיקום → העולם עולה בנקודת ברירת המחדל (${r.secs.toFixed(0)} ש')`); ok(r.errs.length === 0, 'אין שגיאות JS'); }
  console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
