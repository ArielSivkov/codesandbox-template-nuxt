#!/usr/bin/env node
// בדיקות שפיות של העולם (בקשת אריאל 02.12: "שאין שיחים על הכביש – בדיקות הגיוניות פשוטות"), בלי דפדפן.
// כל בדיקה = סוג תקלה שנמצא ואומת בביקורת 02.12; נכשלת על 5f71488 ועוברת אחרי התיקון.
//   node integration/tools/test-sanity.js [תיקיית world]   (ברירת מחדל: integration/world)   קוד יציאה 1 בכישלון
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const WD = path.resolve(process.argv[2] || path.join(__dirname, '..', 'world'));
let failed = 0;
const res = (ok, name, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + ' — ' + msg); if (!ok) failed++; };
const readJ = f => { const b = fs.readFileSync(f); return JSON.parse((b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString()); };

// רוחב הכביש המצויר: הטבלה RW מתוך world.js (מקור אחד; לא מעתיקים מספרים לבדיקה)
const WJS = fs.readFileSync(path.join(WD, 'js', 'world.js'), 'utf8');
const RW = JSON.parse(WJS.match(/const RW = (\[[^\]]*\])/)[1]);
const widthOf = c => RW[c] || 5;   // כמו world.js: RW[r.c] || 5

// כל האריחים: כבישים ב-ITM (אותו פענוח כמו decodeRingEN)
const TD = path.join(WD, 'data', 'tiles', 'v'), tiles = new Map();
for (const f of fs.readdirSync(TD).filter(n => n.endsWith('.json.gz')).sort()) {
  const v = readJ(path.join(TD, f)), key = f.replace('.json.gz', ''), roads = [];
  for (const r of v.rd || []) { let x = v.o[0], y = v.o[1]; const p = []; for (let i = 0; i < r.r.length; i += 2) { x += r.r[i] / 10; y += r.r[i + 1] / 10; p.push(x, y); } if (p.length >= 4) roads.push({ c: r.c, n: r.n || '', p }); }
  tiles.set(key, { v, roads });
}
// מרחק אל שפת האספלט (שלילי = בתוך הכביש) מכל דרך באריח ובשכניו
function asphaltDepth(E, N) {
  const tx = Math.floor(E / 1000), ty = Math.floor(N / 1000); let best = 1e9, road = null;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const t = tiles.get((tx + i) + '_' + (ty + j)); if (!t) continue;
    for (const r of t.roads) { const p = r.p, hw = widthOf(r.c) / 2; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], ay = p[k + 1], dx = p[k + 2] - ax, dy = p[k + 3] - ay, l2 = dx * dx + dy * dy || 1e-9;
      let u = ((E - ax) * dx + (N - ay) * dy) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; const d = Math.hypot(ax + dx * u - E, ay + dy * u - N) - hw; if (d < best) { best = d; road = r; } } } }
  return { d: best, road };
}

// 1) לכל סוג דרך שבנתונים יש רוחב מפורש, והרוחב לא יורד עם הסוג (סוג 5 צויר 5 מ' – הצר ביותר)
{ const cls = new Set(); for (const t of tiles.values()) for (const r of t.roads) cls.add(r.c);
  const missing = [...cls].filter(c => !(RW[c] > 0)), mono = RW.slice(1).every((w, i) => i === 0 || w >= RW[i]);
  res(!missing.length && mono, 'רוחב כביש לכל סוג', `סוגים בנתונים ${[...cls].sort().join(',')}; RW=${JSON.stringify(RW)}; חסר: ${missing.join(',') || 'אין'}; עולה עם הסוג: ${mono}`); }

// 2) פנסי הרחוב (procgen) לא עומדים על אספלט – לא על הציר ('median') ולא על דרך חוצה
{ global.window = undefined; const PG = require(path.join(WD, 'mods', 'procgen', 'js', 'procgen.js'));
  const rules = readJ(path.join(WD, 'mods', 'procgen', 'data', 'style_rules.json'));
  const src = fs.readFileSync(path.join(WD, 'mods', 'procgen', 'js', 'procgen.js'), 'utf8'), HW = JSON.parse(src.match(/const HALF_W = (?:Object\.freeze\()?(\{[^}]*\})/)[1].replace(/(\d+):/g, '"$1":'));
  const off = Object.keys(HW).filter(c => Math.abs(HW[c] - widthOf(+c) / 2) > 0.01);
  res(!off.length, 'procgen: חצי רוחב = חצי הכביש המצויר', off.length ? 'שונה בסוגים ' + off.map(c => `${c} (${HW[c]} מול ${widthOf(+c) / 2})`).join(', ') : 'תואם');
  let n = 0, bad = 0, deep = 0; const ex = [];
  for (const [key, t] of tiles) { const out = PG.generateTile(t.v, rules, {});
    for (const k of ['lamp_curved_led', 'lamp_led_white', 'lamp_ornate_red_double']) { const d = out.kinds[k] && out.kinds[k].data; if (!d) continue;
      for (let i = 0; i < d.length; i += 6) { n++; const E = out.origin[0] + d[i], N = out.origin[1] + d[i + 1], a = asphaltDepth(E, N);
        if (a.d < 0) { bad++; if (a.d < -1) deep++; if (ex.length < 5) ex.push(`E ${E.toFixed(1)} N ${N.toFixed(1)} ${(-a.d).toFixed(2)} מ' בתוך ${a.road.n || 'דרך'} (c${a.road.c})`); } } } }
  res(bad === 0, 'פנסים לא על הכביש', `${bad} מתוך ${n} פנסים על אספלט (${deep} יותר ממטר פנימה)${ex.length ? '; למשל ' + ex.join(' | ') : ''}`); }

if (failed) { console.log(`נכשלו ${failed} בדיקות שפיות`); process.exit(1); }
console.log('כל בדיקות השפיות (בלי דפדפן) עברו');
