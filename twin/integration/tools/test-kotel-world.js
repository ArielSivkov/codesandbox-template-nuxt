// סצנת הכותל בעולם החי (דפדפן, 360×800): node integration/tools/test-kotel-world.js [url-base]
// ① קופצים לשער "רחבת הכותל" → הסצנה נבנית על הבניין הנכון (OSM w817206833), 28 נדבכים, 57 מ' פתוחים
// ② על הכותל אין מזגנים, סוככים, מרפסות ודודי שמש (תוסף הבניינים מדלג עליו)   ③ רחוק (קריית יובל, כ-5 ק"מ) → משתחררת; חוזרים → נבנית שוב
// ④ ?kotel=0 מכבה   ⑤ בלי שגיאות דף. צריך את אריחי הכיסוי הארצי; מקומית: להוסיף &natbase=/il/ (ראה tools/shomer/night.sh)
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
const K = require('../world/adapters/jlm/01-kotel.js');
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?globe=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const open = async extra => { const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '&auto&nointro' + (extra || ''), { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.YZGates, null, { timeout: 180000 }); return { p, errs, ctx }; };
  const st = p => p.evaluate(() => window.YZKotel ? { built: YZKotel.state.built, why: YZKotel.state.why, info: YZKotel.state.info, inScene: !!YZW.world.scene.getObjectByName('jlm-kotel') } : null);

  const { p, errs, ctx } = await open('');
  ok((await st(p)).built === false, 'באשדוד (60 ק"מ מהכותל) הסצנה לא בנויה');
  const g = await p.evaluate(() => YZGates.go('kotel')); ok(g && g.ok, 'קפיצה לשער רחבת הכותל');
  await p.waitForFunction(() => YZKotel.state.built, null, { timeout: 60000 }).catch(() => {});
  let s = await st(p); const I = s.info || {};
  ok(s.built && s.inScene, 'הסצנה נבנתה ונמצאת בסצנה' + (s.built ? '' : ' → ' + s.why));
  ok(I.id === K.OSM_ID, `מולבש הבניין הנכון (${I.id})`); ok(I.courses === 28, '28 נדבכים'); ok(Math.abs(I.height - 18.6) < 0.2, `גובה הקיר מהנתונים: ${I.height} מ'`);
  ok(I.openM === 57 && I.westFaceM > 86 && I.westFaceM < 96, `קטע פתוח ${I.openM} מ' מתוך פאה מערבית של ${I.westFaceM} מ'`); ok(I.pavingQuads > 300, `ריצוף: ${I.pavingQuads} משבצות על הקרקע`);
  ok(I.meshes === 3, '3 רשתות בלבד (קיר, ריצוף, מחיצה)');
  // ② אין ציוד מגורים על הכותל: לבניין אין _yz מבחינת תוסף הבניינים, גם אחרי שזזים (חישוב מחדש של הציוד הקרוב)
  await p.evaluate(async () => { const S = G27.S; S.p.x += 45; await new Promise(r => setTimeout(r, 2500)); S.p.x -= 45; await new Promise(r => setTimeout(r, 1500)); });
  const hushed = await p.evaluate(() => { const c = YZW.world.coords, t = c.wgs84ToItm(YZKotel.core.ANCHOR.lat, YZKotel.core.ANCHOR.lon), o = c.sampleOffset, sc = G27.W.toScene(t.E - o.dE, t.N - o.dN), bl = G27.W.buildingAt(sc.x, sc.z); return bl ? { id: bl.id, yz: bl._yz } : null; });
  ok(hushed && hushed.id === K.OSM_ID && hushed.yz === null, 'תוסף הבניינים מדלג על הכותל (בלי מזגנים, סוככים, מרפסות ודודי שמש)');
  // ③ שחרור וחזרה
  await p.evaluate(() => YZGates.go('kiryat-yovel')); await p.waitForFunction(() => !YZKotel.state.built, null, { timeout: 30000 }).catch(() => {});
  s = await st(p); ok(!s.built && !s.inScene, 'רחוק מהכותל → הסצנה שוחררה (' + s.why + ')');
  const back = await p.evaluate(() => { const c = YZW.world.coords, t = c.wgs84ToItm(YZKotel.core.ANCHOR.lat, YZKotel.core.ANCHOR.lon), o = c.sampleOffset, sc = G27.W.toScene(t.E - o.dE, t.N - o.dN), bl = G27.W.buildingAt(sc.x, sc.z); return bl ? Object.getOwnPropertyDescriptor(bl, '_yz') : 'unloaded'; });
  ok(back === 'unloaded' || !back || !back.get, 'אחרי השחרור הבניין חזר להתנהגות הרגילה (או שהאריח ירד)');
  await p.evaluate(() => YZGates.go('kotel')); await p.waitForFunction(() => YZKotel.state.built, null, { timeout: 60000 }).catch(() => {});
  ok((await st(p)).built, 'חוזרים לכותל → נבנית שוב');
  ok(errs.length === 0, 'בלי שגיאות דף' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : '')); await ctx.close();

  // ④ מתג כיבוי
  { const o = await open('&kotel=0&gate=kotel'); await o.p.waitForFunction(() => YZGates.last, null, { timeout: 60000 }).catch(() => {}); await o.p.waitForTimeout(1500);
    ok(await o.p.evaluate(() => !window.YZKotel && !YZW.world.scene.getObjectByName('jlm-kotel')), '?kotel=0 → הסצנה לא נטענת'); ok(o.errs.length === 0, '?kotel=0 בלי שגיאות דף'); await o.ctx.close(); }

  await b.close(); console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nכל בדיקות הכותל בעולם עברו'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
