// שערי הכניסה בעולם החי (דפדפן, 360×800): node integration/tools/test-gates-world.js [url-base] [out-dir]
// ① ?gate=jerusalem בקישור → נוחתים ליד שער יפו, על הקרקע האמיתית (ירושלים ≈ 750–800 מ'), לא בתוך בניין, עם בניינים מסביב
// ② YZGates.go לכל שאר השערים → אותן בדיקות   ③ שער לא מוכר → נשארים במקום   ④ שורת השערים קיימת בתפריט ☰
// צריך את אריחי הכיסוי הארצי (ענף israel-data): ברירת המחדל מהרשת; מקומית אפשר להוסיף לקישור &natbase=/il/
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
const ITM = require('../world/js/itm.js'); const GATES = require('../world/adapters/69-gates.js');
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?globe=0', OUT = process.argv[3] || '';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const state = () => p.evaluate(() => { const S = G27.S, W = G27.W, x = S.p.x, z = S.p.z; let n = 0;
    for (const t of W.tiles.values()) for (const bl of (t.buildings || t.b || [])) n++;
    return { E: x + W.OX, N: W.OY - z, y: S.p.y, ground: Math.max(W.H(x, z), 0), inB: !!W.buildingAt(x, z), tiles: W.tiles.size, bld: n, pending: W.pending(), last: window.YZGates && YZGates.last, mode: YZW.mode() }; });
  const expect = g => { const r = ITM.wgs84ToItm(g.lat, g.lon); return ITM.itmToSample(r.E, r.N); };
  const check = (g, r, how) => { const e = expect(g), d = Math.hypot(r.E - e.E, r.N - e.N), L = r.last || {};
    ok(L.ok && L.gate === g.id && L.loaded, `${how}: ${g.name} – השער דיווח הצלחה והאזור נטען (${L.waitMs} מ"ש)` + (L.ok ? '' : ' → ' + JSON.stringify(L)));
    ok(d < 40, `${g.name}: ${d.toFixed(1)} מ' מנקודת השער (עד 40 מ', כולל יציאה מבניין)`);
    ok(r.ground > 550 && r.ground < 900, `${g.name}: גובה הקרקע ${r.ground.toFixed(0)} מ' (ירושלים: 550–900 מ')`);
    ok(Math.abs(r.y - r.ground) < 3, `${g.name}: הדמות על הקרקע (הפרש ${(r.y - r.ground).toFixed(2)} מ')`);
    ok(!r.inB, `${g.name}: לא בתוך בניין`); ok(r.mode === 'walk', `${g.name}: מצב הליכה`); };

  // ① כניסה מהקישור
  await p.goto(base + '&auto&nointro&gate=jerusalem', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.YZGates, null, { timeout: 180000 });
  await p.waitForFunction(() => YZGates.last, null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(800); let r = await state();
  const g0 = GATES.find('jerusalem'); check(g0, r, 'קישור ?gate=jerusalem');
  ok(r.tiles > 0, `אריחים בזיכרון סביב השער: ${r.tiles}`);
  if (OUT) { await p.waitForTimeout(2500); await p.screenshot({ path: OUT + '/gate-' + g0.id + '.png' }); }

  // ② שאר השערים דרך הקוד (אותה פונקציה שהתפריט מפעיל)
  for (const g of GATES.GATES.filter(x => x.id !== g0.id)) {
    await p.evaluate(id => YZGates.go(id), g.id); await p.waitForTimeout(600); r = await state(); check(g, r, 'YZGates.go');
    if (OUT) { await p.waitForTimeout(2500); await p.screenshot({ path: OUT + '/gate-' + g.id + '.png' }); }
  }

  // ③ שער לא מוכר: נשארים במקום, בלי שגיאה
  { const before = await state(); const res = await p.evaluate(() => YZGates.go('atlantis')); const after = await state();
    ok(res && res.ok === false && res.why === 'unknown-gate', 'שער לא מוכר → ok:false, unknown-gate');
    ok(Math.hypot(after.E - before.E, after.N - before.N) < 0.5, 'שער לא מוכר → הדמות לא זזה'); }

  // ④ התפריט: השורה מתווספת בכל בנייה מחדש של התפריט, עם כפתור לכל שער
  { const n = await p.evaluate(() => { const m = document.getElementById('menu'); if (!m) return -1; m.innerHTML = '<div id="stats"></div>'; return new Promise(res => setTimeout(() => res(m.querySelectorAll('#yzGatesRow [data-gate]').length), 150)); });
    ok(n === GATES.GATES.length, `שורת השערים בתפריט: ${n} כפתורים (צפוי ${GATES.GATES.length})`); }

  ok(errs.length === 0, 'בלי שגיאות דף' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nכל בדיקות השערים בעולם עברו'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
