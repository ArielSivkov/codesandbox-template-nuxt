// בדיקות שפיות בדפדפן (בקשת אריאל 02.12: "שאין שיחים על הכביש, שהמשחק עובד בצורה הגיונית וחלקה"): node tools/test-sanity-browser.js [url]
// כל בדיקה = סוג תקלה שאומת בביקורת 02.12 ברחוב החי (רדיוס 185 מ' מהבית); נכשלת על 5f71488. קוד יציאה 1 בכישלון.
// לא מודדים מהירות (SwiftShader איטי) – רק היגיון: מה עומד איפה, קפיצות מצלמה, רכב בתוך רכב/בניין.
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const url = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })).newPage();
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  await p.goto(url); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 });
  const r = await p.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)), W = YZW.world, WD = W.data.W, G = W.G27, out = {};
    YZW.setTime({ preset: 'noon' });   // רכבי היום (fleetDay) נכללים
    for (let i = 0; i < 600 && !(window.YZLiveStreet && YZLiveStreet.fleet && window.YZVeg && YZVeg.veg && YZVeg.keys.size && YZLiveStreet.vegDone); i++) await sleep(200);
    await sleep(1500);
    const home = W.coords.toScene(W.home.E, W.home.N), R = 185, P0 = W.player.pos;
    out.startD = Math.hypot(P0.x - home.x, P0.z - home.z);   // השחקן התחיל בבית (אחרת כל הבדיקות בודקות מקום אחר)
    const near = o => Math.hypot(o.x - home.x, o.z - home.z) < R;
    // עומק בתוך האספלט המצויר: חצי רוחב פחות המרחק לציר, על כל הכבישים הטעונים (>0 = על הכביש)
    const depth = (x, z) => { let best = -1e9, nm = ''; for (const t of WD.tiles.values()) { if (!t.roads) continue; for (const rd of t.roads) { const q = rd.p;
      for (let i = 0; i < q.length / 2 - 1; i++) { const ax = q[i * 2], az = q[i * 2 + 1], dx = q[i * 2 + 2] - ax, dz = q[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1e-9; let s = ((x - ax) * dx + (z - az) * dz) / l2; s = s < 0 ? 0 : s > 1 ? 1 : s;
        const d = rd.w / 2 - Math.hypot(ax + dx * s - x, az + dz * s - z); if (d > best) { best = d; nm = rd.name; } } } } return { d: best, nm }; };
    const itm = o => { const it = W.coords.toITM(o.x, o.z); return 'E ' + it.E.toFixed(1) + ' N ' + it.N.toFixed(1); };
    const list = (arr, f) => arr.slice(0, 4).map(f).join(' | ');
    // 1) צמחייה על הכביש
    { const pl = YZVeg.veg.plantsNear(home.x, home.z, R), bad = pl.map(q => Object.assign(q, depth(q.x, q.z))).filter(q => q.d > 0);
      out.veg = { n: pl.length, bad: bad.length, ex: list(bad, q => `${q.code} ${itm(q)} ${q.d.toFixed(2)} מ' בתוך ${q.nm}`) }; }
    // 2) עמודי רמזור על הכביש
    { const ps = []; for (const t of WD.tiles.values()) for (const q of t.sigPoles || []) if (near(q)) ps.push(Object.assign({ x: q.x, z: q.z }, depth(q.x, q.z)));
      const bad = ps.filter(q => q.d > 0); out.sig = { n: ps.length, bad: bad.length, ex: list(bad, q => `${itm(q)} ${q.d.toFixed(2)} מ' בתוך ${q.nm}`) }; }
    // 3) עצי חצר ברחוב החי: גזע לפחות 1.5 מ' מקיר בית
    { const tr = (YZLiveStreet.trees || []).filter(q => YZVeg.veg.plantsNear(q.x, q.z, 0.6).length), bad = tr.filter(q => WD.buildingAt(q.x, q.z, 1.5));
      out.yard = { n: tr.length, bad: bad.length, ex: list(bad, q => `${q.sp} ${itm(q)} ליד ${WD.buildingAt(q.x, q.z, 1.5).id}`) }; }
    // 4) רכבים חונים: לא על ציר כביש (רכב באמצע הנתיב / בקצה הרחוב)
    const cars = [...((YZLiveStreet.fleet || {}).items || []), ...((YZLiveStreet.fleetDay || {}).items || [])].filter(c => c && c.live);
    { const bad = cars.map(c => Object.assign({ x: c.x, z: c.z }, depth(c.x, c.z))).filter(c => c.d > 0).filter(c => { const t = [...WD.tiles.values()]; let m = 1e9;
        for (const tt of t) for (const rd of tt.roads || []) { const q = rd.p; for (let i = 0; i < q.length / 2 - 1; i++) { const ax = q[i * 2], az = q[i * 2 + 1], dx = q[i * 2 + 2] - ax, dz = q[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1e-9; let s = ((c.x - ax) * dx + (c.z - az) * dz) / l2; s = s < 0 ? 0 : s > 1 ? 1 : s; m = Math.min(m, Math.hypot(ax + dx * s - c.x, az + dz * s - c.z)); } }
        c.cl = m; return m < 1.2; });
      out.parked = { n: cars.length, bad: bad.length, ex: list(bad, c => `${itm(c)} ${c.cl.toFixed(2)} מ' מהציר`) }; }
    // 5) רכב השחקן בבית לא בתוך רכב חונה
    { const S = G.S; let m = 1e9; for (const c of cars) m = Math.min(m, Math.hypot(c.x - S.car.x, c.z - S.car.z)); out.spawnCar = m; }
    // 6) קישור/הצבה שנוחתת על בניין: הרכב לא בתוך בניין
    { let tried = 0; const ids = ['w543568901', 'w543568891', 'w543568900', 'w543568887', 'w543568888', 'w543568895'], bad = [];
      for (const id of ids) { const bb = W.data.buildingById(id); if (!bb || !bb.p) continue; tried++; let sx = 0, sz = 0, n = bb.p.length / 2; for (let i = 0; i < n; i++) { sx += bb.p[i * 2]; sz += bb.p[i * 2 + 1]; }
        const it = W.coords.toITM(sx / n, sz / n); YZW.placeAt(it.E, it.N, 0); const inb = WD.buildingAt(G.S.car.x, G.S.car.z, 0); if (inb) bad.push(id + '→' + inb.id); }
      out.place = { n: tried, bad }; }
    return out;
  });
  require('fs').writeFileSync(process.env.SANITY_OUT || '/dev/null', JSON.stringify(r, null, 1));
  ok(r.veg.bad === 0, `צמחייה לא על הכביש: ${r.veg.bad} מתוך ${r.veg.n} צמחים ב-185 מ' על אספלט${r.veg.ex ? ' — ' + r.veg.ex : ''}`);
  ok(r.sig.bad === 0, `עמודי רמזור לא על הכביש: ${r.sig.bad} מתוך ${r.sig.n}${r.sig.ex ? ' — ' + r.sig.ex : ''}`);
  ok(r.yard.n > 0 && r.yard.bad === 0, `עצי חצר לפחות 1.5 מ' מקיר הבית: ${r.yard.bad} מתוך ${r.yard.n} צמודים/בתוך בית${r.yard.ex ? ' — ' + r.yard.ex : ''}`);
  ok(r.parked.n > 0 && r.parked.bad === 0, `רכבים חונים לא על ציר הכביש (≥1.2 מ'): ${r.parked.bad} מתוך ${r.parked.n}${r.parked.ex ? ' — ' + r.parked.ex : ''}`);
  ok(r.spawnCar >= 2.5, `רכב השחקן בבית לא בתוך רכב חונה: הקרוב ${r.spawnCar.toFixed(2)} מ' (סף 2.5)`);
  ok(r.startD < 15, `השחקן מתחיל בבית: ${r.startD.toFixed(1)} מ' מנקודת הבית`);
  ok(r.place.n > 0 && !r.place.bad.length, `הצבה על בניין לא מחנה את הרכב בתוכו: ${r.place.bad.length} מתוך ${r.place.n}${r.place.bad.length ? ' — ' + r.place.bad.join(', ') : ''}`);
  await b.close();
  console.log(fail ? `נכשלו ${fail} בדיקות שפיות בדפדפן` : 'כל בדיקות השפיות בדפדפן עברו'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
