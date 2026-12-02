// בדיקת שערי הכניסה (לוגיקה טהורה): node integration/tools/test-gates.js
const G = require('../world/adapters/69-gates.js');
const ITM = require('../world/js/itm.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// 1) הרשימה: מזהים ייחודיים, כל שער בתוך תחום ירושלים (אותו bbox כמו ב-pipeline/cities.json) ועם כיוון חוקי
{ const ids = G.GATES.map(g => g.id); ok(new Set(ids).size === ids.length && ids.length >= 6, `${ids.length} שערים, מזהים ייחודיים`);
  const BB = [35.10, 31.70, 35.27, 31.85];
  ok(G.GATES.every(g => g.city === 'jerusalem' && g.lon >= BB[0] && g.lon <= BB[2] && g.lat >= BB[1] && g.lat <= BB[3]), 'כל השערים בתוך תחום ירושלים');
  ok(G.GATES.every(g => g.name && g.face >= 0 && g.face < 360), 'לכל שער שם וכיוון מבט 0–359'); }

// 2) כינויים: jerusalem / ירושלים → שער יפו; לא תלוי באותיות גדולות; לא מוכר → null
{ ok(G.find('jerusalem').id === 'jaffa-gate' && G.find('ירושלים').id === 'jaffa-gate' && G.find('JLM').id === 'jaffa-gate', 'jerusalem / ירושלים / JLM → שער יפו');
  ok(G.find('Kotel').id === 'kotel' && G.find(' gonen ').id === 'gonen' && G.find('katamonim').id === 'gonen', 'מזהה ישיר, רווחים וכינוי שכונה');
  ok(G.find('atlantis') === null && G.find('') === null && G.find(null) === null, 'שער לא מוכר / ריק → null');
  ok(Object.values(G.ALIAS).every(id => G.GATES.some(g => g.id === id)), 'כל כינוי מצביע על שער קיים'); }

// 3) קריאת הקישור
{ ok(G.parse('?auto&nointro') === null && G.parse('') === null, 'בלי בקשה → null');
  ok(G.parse('?gate=jerusalem&auto').gate.id === 'jaffa-gate', '?gate=jerusalem');
  const e = G.parse('?gate=nowhere'); ok(e.error === 'unknown-gate' && e.value === 'nowhere', 'שער לא מוכר → שגיאה עם הערך');
  const p = G.parse('?ll=31.77668,35.22735'); ok(p.gate && near(p.gate.lat, 31.77668) && near(p.gate.lon, 35.22735) && p.gate.id === 'll', '?ll=lat,lon');
  ok(G.parse('?ll=abc,35').error === 'bad-ll' && G.parse('?ll=31.7').error === 'bad-ll' && G.parse('?ll=95,35').error === 'bad-ll' && G.parse('?ll=,').error === 'bad-ll', 'll שבור / חסר / מחוץ לטווח → שגיאה');
  ok(G.parse('?gate=kotel&ll=1,1').gate.id === 'kotel', 'gate גובר על ll'); }

// 4) כיוון מבט: קדימה = (sin h, cos h) בציר x מזרח / z דרום
{ const f = d => { const h = G.yaw(d); return [Math.sin(h), Math.cos(h)]; };
  const [nx, nz] = f(0), [ex, ez] = f(90), [sx, sz] = f(180), [wx, wz] = f(270);
  ok(near(nx, 0, 1e-9) && near(nz, -1, 1e-9), 'צפון = z שלילי'); ok(near(ex, 1, 1e-9) && near(ez, 0, 1e-9), 'מזרח = x חיובי');
  ok(near(sx, 0, 1e-9) && near(sz, 1, 1e-9), 'דרום = z חיובי'); ok(near(wx, -1, 1e-9) && near(wz, 0, 1e-9), 'מערב = x שלילי'); }

// 5) יציאה מבניין: PUSH_M מעבר לקיר, באותו כיוון; נקודה שבדיוק על הקיר לא מחזירה NaN
{ const p = G.pushOut(10, 5, { px: 14, pz: 5 }); ok(near(p.x, 14 + G.PUSH_M) && near(p.z, 5), `מטר וחמישית מעבר לקיר (${G.PUSH_M} מ')`);
  const q = G.pushOut(3, 3, { px: 3, pz: 3 }); ok(Number.isFinite(q.x) && Number.isFinite(q.z), 'נקודה על הקיר → מספרים סופיים'); }

// 6) גבולות העולם
{ const B = { minx: -100, maxx: 100, minz: -50, maxz: 50 };
  ok(G.inBounds({ x: 0, z: 0 }, B) && G.inBounds({ x: 100, z: -50 }, B), 'בפנים ועל הקצה'); ok(!G.inBounds({ x: 101, z: 0 }, B) && !G.inBounds({ x: 0, z: 51 }, B), 'בחוץ');
  ok(!G.inBounds(null, B) && !G.inBounds({ x: 0, z: 0 }, null), 'בלי נקודה / בלי גבולות → לא'); }

// 7) כל שער נופל בתוך הכיסוי הארצי (bbox_sample של nat.json, ענף israel-data) ובמסגרת הדגימה ליד ירושלים (מזרח 213–226 ק"מ, צפון 626–634 ק"מ)
{ const NAT = [122000, 377000, 286000, 807000]; let all = true, jl = true;
  for (const g of G.GATES) { const r = ITM.wgs84ToItm(g.lat, g.lon), s = ITM.itmToSample(r.E, r.N);
    if (!(s.E > NAT[0] && s.E < NAT[2] && s.N > NAT[1] && s.N < NAT[3])) all = false;
    if (!(s.E > 213000 && s.E < 226000 && s.N > 626000 && s.N < 634000)) jl = false; }
  ok(all, 'כל השערים בתוך הכיסוי הארצי'); ok(jl, 'כל השערים במסגרת הדגימה של ירושלים');
  const r = ITM.wgs84ToItm(31.77668, 35.22735); ok(Math.abs(r.E - 221626) < 3 && Math.abs(r.N - 631556) < 3, `שער יפו ב-ITM: ${Math.round(r.E)}/${Math.round(r.N)} (צפוי 221626/631556 ±3 מ')`); }

// באג משחק 02.12: אריח יעד שלא נטען (נכשל/ריק/שטוח) = עולם אפור ריק → השער חייב לזהות ולא לנחות שם
{ ok(typeof G.tileKey === 'function' && G.tileKey(220118.5, 630797.7) === '220_630', 'מפתח אריח היעד (1 ק"מ)');
  ok(typeof G.tileReal === 'function' && G.tileReal({ hgt: [1] }) && !G.tileReal(undefined) && !G.tileReal({ failed: true }) && !G.tileReal({ hgt: [1], empty: true }) && !G.tileReal({ key: 'x', empty: true }), 'אריח נכשל/ריק/חסר ≠ אזור טעון'); }

console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nכל בדיקות השערים עברו'); process.exit(fail ? 1 : 0);
