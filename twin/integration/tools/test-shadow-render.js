// בדיקת דפדפן: הצל שהעולם מצייר (מפת צללים של three, הגדרות adapters/61-beauty.js; מצגת היזם – ESHPresent.shadow, שכבות present-*; המראה המקצועי – LookPro.SHADOW, שכבות lookpro-*) מול הצל המדויק של physics/src/shadow.js
// (shadowRegions – סכום מינקובסקי, נבדק מול צעידה לאורך הקרן). בניין L (30×30 עם חריץ 20×20, גובה 20 מ') על קרקע שטוחה.
//   node integration/tools/test-shadow-render.js [base]   (base = http://localhost:8952 – השרת שמגיש את integration/)
// מודד: ① קצה הצל לאורך כיוון הצל (מ'), ② IoU של הצל על הקרקע מחוץ לטביעה, ③ "אקנה" – פיקסלים מוצלים על גג/קיר מואר של תיבה.
// מקור הסטייה הידוע: normalBias מזיז את נקודת הדגימה לאורך הנורמל → על קרקע הצל מתקצר ב-normalBias·cot(גובה השמש).
const path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
(async () => {
  const base = process.argv[2] || 'http://localhost:8952';
  const S = await import(path.resolve(__dirname, '../../physics/src/shadow.js'));
  const exe = require('fs').existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {};
  const b = await chromium.launch({ ...exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 400, height: 400 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '/tools/shadow-render.html'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  if (process.env.SHADOW_PARAMS) await p.evaluate(f => { window.YZBeauty.shadow.params = eval(f); }, process.env.SHADOW_PARAMS);
  if (process.env.LP_PARAMS) await p.evaluate(f => { window.LookPro.SHADOW.params = eval(f); }, process.env.LP_PARAMS);   // ניסוי במראה המקצועי   // ניסוי: SHADOW_PARAMS='(t,e)=>({bias:..,normalBias:..})'
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  const D2R = Math.PI / 180;
  const L = [[-15, -15], [15, -15], [15, -5], [-5, -5], [-5, 15], [-15, 15]];   // צורת L (x מזרח, z דרום)
  const BOX = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
  const H = 20, cases = [[160, 60], [200, 45], [240, 30], [110, 20], [265, 15], [95, 10], [250, 5]];   // [אזימוט, גובה]
  const out = [];
  for (const tier of (process.env.SHADOW_TIERS || 'medium,high,present-touch,present-desk,lookpro-medium,lookpro-high').split(',')) for (const [az, el] of cases) {
    const sd = { x: Math.sin(az * D2R) * Math.cos(el * D2R), y: Math.sin(el * D2R), z: -Math.cos(az * D2R) * Math.cos(el * D2R) };
    const len = H / Math.tan(el * D2R), hx = -Math.sin(az * D2R), hz = Math.cos(az * D2R);    // כיוון הצל (הרחק מהשמש)
    const half = Math.ceil((len + 25) / 2 / 5) * 5 + 10, c = [hx * len / 2, hz * len / 2], px = Math.round(half * 2 / 0.25);   // 0.25 מ' לפיקסל
    const r = await p.evaluate(o => window.renderShadow(o), { foot: L, h: H, az, el, tier, target: c, view: { half, px, c } });
    const reg = S.shadowRegions(L, H, sd), mpp = 2 * half / px;
    let inter = 0, uni = 0, tipR = -1e9, tipT = -1e9;
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const X = c[0] - half + (i + 0.5) * mpp, Z = c[1] + half - (j + 0.5) * mpp;   // שורה 0 בקריאת הפיקסלים = תחתית המסך; למעלה במסך = צפון (−z), ולכן למטה = z גדול
      if (S.pointInPolygon(X, Z, L)) continue;                       // הגג – נבדק בנפרד
      const k = j * px + i, lit = r.off[k], sh = r.on[k], amb = r.amb;
      const rs = lit - sh > 0.5 * (lit - amb), ts = S.inShadowRegions(X, Z, reg);
      if (rs && ts) inter++; if (rs || ts) uni++;
      const a = X * hx + Z * hz; if (rs && a > tipR) tipR = a; if (ts && a > tipT) tipT = a;
    }
    const iou = inter / uni, dTip = tipR - tipT, expect = r.nb / Math.tan(el * D2R);
    // אקנה: תיבה – גג וקיר מואר לא אמורים לקבל צל בכלל
    const top = await p.evaluate(o => window.renderShadow(o), { foot: BOX, h: H, az, el, tier, view: { half: 12, px: 96 } });
    const side = await p.evaluate(o => window.renderShadow(o), { foot: BOX, h: H, az, el, tier, side: { c: [0, 0], y: 10 }, view: { half: 12, px: 96 } });
    const acne = q => { let n = 0, m = 0; for (let k = 0; k < q.on.length; k++) { const lit = q.off[k]; if (lit < q.amb + 20) continue; m++; if (lit - q.on[k] > 0.25 * (lit - q.amb)) n++; } return m ? n / m : 0; };
    // בגג: רק פיקסלי הגג (מבט מלמעלה, 96px על 24 מ' – הגג 20×20 באמצע, שוליים 1 מ')
    const roof = (() => { let n = 0, m = 0; for (let j = 0; j < 96; j++) for (let i = 0; i < 96; i++) { const x = -12 + (i + 0.5) * 0.25, z = 12 - (j + 0.5) * 0.25; if (Math.abs(x) > 9 || Math.abs(z) > 9) continue; const k = j * 96 + i, lit = top.off[k]; m++; if (lit - top.on[k] > 0.25 * (lit - top.amb)) n++; } return n / m; })();
    const wall = acne(side);
    // גג רעפים משופע DoubleSide (MAT.tile): מבט מכיוון השמש, רק הפיקסלים המוארים
    const gab = await p.evaluate(o => window.renderShadow(o), { foot: BOX, h: H, az, el, tier, gable: [-10, -10, 10, 10], side: { c: [0, 0], y: H + 3 }, view: { half: 16, px: 128 } });
    const tile = acne(gab);
    out.push({ tier, az, el, nb: r.nb, texel: r.texel, iou, dTip, expect, roof, wall, tile });
    console.log(`${tier.padEnd(6)} שמש ${az}°/${String(el).padStart(2)}°  normalBias ${r.nb.toFixed(3)} (טקסל ${r.texel.toFixed(3)})  קצה ${dTip >= 0 ? '+' : ''}${dTip.toFixed(2)} מ' (צפוי ${(-expect).toFixed(2)})  IoU ${iou.toFixed(4)}  אקנה גג ${(roof * 100).toFixed(2)}% קיר ${(wall * 100).toFixed(2)}% רעפים ${(tile * 100).toFixed(2)}%`);
  }
  await b.close();
  const worst = Math.max(...out.map(o => Math.abs(o.dTip)));
  // סף: ±1 מ' בשמש 10° ומעלה; ב-5° ±2 מ' (דיוק שלב 1: מיקום ±2 מ'), כי normalBias·cot(5°) לבדו ~1.7 מ' – מסומן מקורב ב-61-beauty.js
  // מצגת היזם בטלפון (present-touch): מפה 2048 על מסגרת קבועה של 640 מ' – טקסל 0.31 מ', כפול מהעולם; הסף בהתאם (±1.5 / ±2.5 מ'),
  // ו-IoU ≥ 0.90 (שוליים מטושטשים ברדיוס PCF 3 על צל קצר בשמש גבוהה). שאר השכבות – הסף של העולם.
  const tol = (el, tier) => tier === 'present-touch' ? (el >= 10 ? 1.5 : 2.5) : (el >= 10 ? 1.0 : 2.0);
  const iouMin = tier => tier.startsWith('present-') ? 0.90 : 0.95, acneMax = tier => tier === 'present-touch' ? 0.003 : 0.002;
  ok(errs.length === 0, `אין שגיאות JS (${errs.length})`);
  for (const o of out) ok(Math.abs(o.dTip) <= tol(o.el, o.tier), `${o.tier} ${o.el}°: קצה הצל ${o.dTip.toFixed(2)} מ' מהמדויק (≤ ${tol(o.el, o.tier)})`);
  for (const o of out) ok(o.iou >= iouMin(o.tier), `${o.tier} ${o.el}°: IoU ${o.iou.toFixed(4)} ≥ ${iouMin(o.tier)}`);
  for (const o of out) { const A = acneMax(o.tier); ok(o.roof <= A && o.wall <= A && o.tile <= A, `${o.tier} ${o.el}°: בלי אקנה (גג ${(o.roof * 100).toFixed(2)}%, קיר ${(o.wall * 100).toFixed(2)}%, רעפים ${(o.tile * 100).toFixed(2)}% ≤ ${(A * 100).toFixed(1)}%)`); }
  console.log(`הסטייה הגדולה בקצה הצל: ${worst.toFixed(2)} מ'`);
  if (process.env.SHADOW_JSON) require('fs').writeFileSync(process.env.SHADOW_JSON, JSON.stringify(out, null, 1));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
