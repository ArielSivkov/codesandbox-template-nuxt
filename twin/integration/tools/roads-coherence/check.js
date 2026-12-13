#!/usr/bin/env node
/* קוהרנטיות מערכת הכבישים – בדיקה גאומטרית בלי דפדפן (Node בלבד, בלי תלויות).
 *   node twin/integration/tools/roads-coherence/check.js [--json out.json] [--strict]
 * קורא את אריחי הכבישים (data/tiles = העיר, data/regions/south-coast = האזור) ואת מוקדי הכוח (data/national),
 * ומחשב: יישור בין השכבות, מיפוי סוגי כביש עיר↔אזור, קצוות תלויים, תפרי אריחים, כפילויות, עוגני ITM אמיתי.
 * כל הקואורדינטות במסגרת הדגימה (sample frame); ITM אמיתי = דגימה + SAMPLE_OFFSET (js/itm.js).
 * --strict: יוצא עם קוד 1 אם נשבר אחד הסיפים בסוף הקובץ (THRESH). */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const WORLD = path.join(__dirname, '..', '..', 'world'), D = path.join(WORLD, 'data');
const ITM = require(path.join(WORLD, 'js', 'itm.js'));
const OFF = ITM.SAMPLE_OFFSET;
const THRESH = { alignP50: 3, alignedShare: 0.5, cityDangleRate: 0.13, regDangleRate: 0.12, cityDupSameClass: 2, regDupSameClass: 0,   // בסיס מדוד 13.12; העיר נעולה (test-regional שומר data/tiles ללא שינוי)
    anchorMaxM: 150 };

function loadTiles(dir) {
  const roads = [], tiles = new Map();
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.json.gz')) continue;
    const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))));
    const [tx, ty] = j.k.split('_').map(Number); tiles.set(j.k, { tx, ty, n: 0 });
    for (const r of j.rd || []) {
      let x = j.o[0], y = j.o[1]; const p = [];
      for (let i = 0; i < r.r.length; i += 2) { x += r.r[i] / 10; y += r.r[i + 1] / 10; p.push([x, y]); }
      if (p.length < 2) continue;
      roads.push({ c: r.c, n: r.n || '', p, tile: j.k, tx, ty, id: roads.length }); tiles.get(j.k).n++;
    }
  }
  return { roads, tiles };
}
// ---- אינדקס מרחבי של קטעים (רשת 50 מ')
const CELL = 50;
function buildIndex(roads) {
  const g = new Map();
  for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) {
    const [ax, ay] = r.p[i], [bx, by] = r.p[i + 1];
    const x0 = Math.floor(Math.min(ax, bx) / CELL), x1 = Math.floor(Math.max(ax, bx) / CELL), y0 = Math.floor(Math.min(ay, by) / CELL), y1 = Math.floor(Math.max(ay, by) / CELL);
    for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = a + ',' + b; let l = g.get(k); if (!l) g.set(k, l = []); l.push([r, i]); }
  }
  return g;
}
function segD(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1e-9; let s = ((px - ax) * dx + (py - ay) * dy) / l; s = s < 0 ? 0 : s > 1 ? 1 : s; return Math.hypot(ax + dx * s - px, ay + dy * s - py); }
/** הכביש הקרוב ביותר (≤ maxD) שאינו ב-skip */
function nearest(idx, x, y, maxD, skip) {
  let best = null, bd = maxD; const R = Math.ceil(maxD / CELL), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let a = cx - R; a <= cx + R; a++) for (let b = cy - R; b <= cy + R; b++) { const l = idx.get(a + ',' + b); if (!l) continue;
    for (const [r, i] of l) { if (skip && skip(r)) continue; const d = segD(x, y, r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1]); if (d < bd) { bd = d; best = { r, i, d }; } } }
  return best;
}
const pct = (a, q) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null;
const toReal = (x, y) => ({ E: Math.round(x + OFF.dE), N: Math.round(y + OFF.dN) });

const city = loadTiles(path.join(D, 'tiles', 'v')), reg = loadTiles(path.join(D, 'regions', 'south-coast', 'tiles', 'v'));
const cIdx = buildIndex(city.roads), rIdx = buildIndex(reg.roads);
const R = { frame: { sample_offset: OFF }, counts: { cityRoads: city.roads.length, regRoads: reg.roads.length, cityTiles: city.tiles.size, regTiles: reg.tiles.size } };
const issues = [];   // {sev, kind, msg, E, N}
const add = (sev, kind, msg, x, y) => issues.push(Object.assign({ sev, kind, msg }, x == null ? {} : toReal(x, y)));

// ---- 1. יישור עיר מול אזור (באריחים המשותפים) + 2. מיפוי סוגים
{
  const d = [], conf = {}; let noMatch = 0, tot = 0;
  for (const r of city.roads) { if (!reg.tiles.has(r.tile)) continue;
    for (let i = 0; i < r.p.length - 1; i++) { const mx = (r.p[i][0] + r.p[i + 1][0]) / 2, my = (r.p[i][1] + r.p[i + 1][1]) / 2; tot++;
      const m = nearest(rIdx, mx, my, 12); if (!m) { noMatch++; continue; } d.push(m.d); const k = r.c + '→' + m.r.c; conf[k] = (conf[k] || 0) + 1; } }
  d.sort((a, b) => a - b);
  R.align = { samples: tot, matched: d.length, unmatchedShare: +(noMatch / tot).toFixed(3), p50: +pct(d, .5).toFixed(2), p90: +pct(d, .9).toFixed(2), within3m: +(d.filter(v => v <= 3).length / d.length).toFixed(3) };
  R.classMap = conf;   // סוג עיר → סוג אזור
}

// ---- 3. קצוות תלויים ותפרי אריחים
function dangling(set, idx, label) {
  const out = { total: 0, dangling: 0, seam: 0, byClass: {} }; const ends = [];
  for (const r of set.roads) for (const e of [0, r.p.length - 1]) {
    const [x, y] = r.p[e]; out.total++;
    const m = nearest(idx, x, y, 4, q => q === r); if (m) continue;
    // קצה של מעבר אריח: על/ליד הגבול הדרומי/מזרחי… לא נחתך בנתונים, נספור קרבה לגבול כדי להבדיל
    const ex = ((x % 1000) + 1000) % 1000, ey = ((y % 1000) + 1000) % 1000, near = Math.min(ex, 1000 - ex, ey, 1000 - ey) < 6;
    out.dangling++; if (near) out.seam++; out.byClass[r.c] = (out.byClass[r.c] || 0) + 1; ends.push({ r, x, y, near });
  }
  out.rate = +(out.dangling / out.total).toFixed(3); return { out, ends };
}
const cd = dangling(city, cIdx, 'city'), rd = dangling(reg, rIdx, 'reg');
R.dangling = { city: cd.out, region: rd.out };
// קצה תלוי של כביש ראשי (סוג ≥4 בעיר, 3 באזור) = מועמד לקטע שנקטע
for (const e of cd.ends) if (e.r.c >= 4 && !e.near) add('בינוני', 'dangling-city-main', `קצה תלוי של כביש ראשי (סוג ${e.r.c}${e.r.n ? ', ' + e.r.n : ''}) באריח ${e.r.tile}`, e.x, e.y);
let regMain = 0; for (const e of rd.ends) if (e.r.c === 3) { regMain++; if (regMain <= 40) add('בינוני', 'dangling-region-main', `קצה תלוי של כביש ראשי אזורי (${e.r.n || 'ללא שם'}) באריח ${e.r.tile}`, e.x, e.y); }
R.dangling.regionMainEnds = regMain;

// ---- 4. כפילויות: שני כבישים נפרדים (באורך ≥ 10 מ') שרוב אורכם (≥ 80%, דגימה כל 2 מ') בתוך 1 מ' זה מזה
const lenOf = r => { let l = 0; for (let i = 1; i < r.p.length; i++) l += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]); return l; };
function samples(r, step) { const o = []; for (let i = 0; i < r.p.length - 1; i++) { const [ax, ay] = r.p[i], [bx, by] = r.p[i + 1], L = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.ceil(L / step)); for (let s = 0; s < k; s++) o.push([ax + (bx - ax) * s / k, ay + (by - ay) * s / k]); } o.push(r.p[r.p.length - 1]); return o; }
function dups(set, idx) {
  const seen = new Set(), res = { same: [], cross: [] };
  for (const r of set.roads) {
    r.len = r.len || lenOf(r); if (r.len < 10) continue;
    const sm = samples(r, 2), cnt = new Map();
    for (const [x, y] of sm) { const hit = new Set(); for (const [q, i] of (function* () { const R = 1, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); for (let a = cx - R; a <= cx + R; a++) for (let b = cy - R; b <= cy + R; b++) { const l = idx.get(a + ',' + b); if (l) yield* l; } })()) { if (q === r || hit.has(q)) continue; if (segD(x, y, q.p[i][0], q.p[i][1], q.p[i + 1][0], q.p[i + 1][1]) <= 1.0) { hit.add(q); cnt.set(q, (cnt.get(q) || 0) + 1); } } }
    for (const [o, c] of cnt) { if (c / sm.length < 0.8) continue; o.len = o.len || lenOf(o); if (o.len < 0.5 * r.len) continue;
      const k = r.id < o.id ? r.id + '_' + o.id : o.id + '_' + r.id; if (seen.has(k)) continue; seen.add(k);
      (r.c === o.c ? res.same : res.cross).push({ a: r, b: o }); }
  }
  return res;
}
const cdup = dups(city, cIdx), rdup = dups(reg, rIdx);
R.duplicates = { city: { sameClass: cdup.same.length, crossClass: cdup.cross.length }, region: { sameClass: rdup.same.length, crossClass: rdup.cross.length } };
for (const [lbl, du] of [['עיר', cdup], ['אזור', rdup]]) {
  for (const q of du.same.slice(0, 25)) add('גבוה', 'dup-same', `כפילות (${lbl}): שני כבישים מאותו סוג ${q.a.c} באותו נתיב (${q.a.n || '–'} / ${q.b.n || '–'}) באריחים ${q.a.tile}/${q.b.tile}`, q.a.p[0][0], q.a.p[0][1]);
  for (const q of du.cross.slice(0, 25)) add('בינוני', 'dup-cross', `חפיפה (${lbl}): סוג ${q.a.c} על סוג ${q.b.c} באותו נתיב (${q.a.n || '–'} / ${q.b.n || '–'})`, q.a.p[0][0], q.a.p[0][1]);
}

// ---- 5. חיבור בין השכבות: כבישים אזוריים (סוג ≥2) שנכנסים לתחום העיר ופוגשים רחוב עירוני
{
  const idxJ = JSON.parse(fs.readFileSync(path.join(D, 'index.json'), 'utf8')), bb = idxJ.cities.ashdod.bbox_itm;   // מסגרת דגימה
  const inB = (x, y) => x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3];
  let cross = 0, joined = 0; const gaps = [];
  for (const r of reg.roads) { if (r.c < 2) continue;
    for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1]; if (inB(a[0], a[1]) === inB(b[0], b[1])) continue;
      const [x, y] = inB(a[0], a[1]) ? a : b; if (!city.tiles.has(Math.floor(x / 1000) + '_' + Math.floor(y / 1000))) continue; cross++;   // אריח עיר חסר = מחוץ לכיסוי, לא תקלה
      const m = nearest(cIdx, x, y, 25); if (m) joined++; else gaps.push({ r, x, y }); } }
  R.layerJoin = { regionRoadsEnteringCityTiles: cross, joinedToCityStreetWithin25m: joined };
  for (const g of gaps.slice(0, 30)) add('גבוה', 'layer-gap', `כביש אזורי סוג ${g.r.c} (${g.r.n || 'ללא שם'}) נכנס לתחום העיר ואין רחוב עירוני במרחק 25 מ'`, g.x, g.y);
}

// ---- 6. עוגני ITM אמיתי: מוקדי הכוח שבתוך האזור → מרחק לכביש הקרוב (אחרי הסטת הדגימה)
{
  const gj = JSON.parse(fs.readFileSync(path.join(D, 'national', 'power_centers_100.geojson'), 'utf8')), a = [];
  const reg0 = JSON.parse(fs.readFileSync(path.join(D, 'index.json'), 'utf8')).regions['south-coast'].bbox_itm;
  for (const f of gj.features) { const p = f.properties, x = p.itm_e - OFF.dE, y = p.itm_n - OFF.dN; if (x < reg0[0] || x > reg0[2] || y < reg0[1] || y > reg0[3]) continue;
    const m = nearest(rIdx, x, y, 2000), m2 = nearest(cIdx, x, y, 2000); const d = m ? m.d : null; a.push({ id: p.id, name: p.name_he, distRegion: d && +d.toFixed(0), distCity: m2 && +m2.d.toFixed(0) });
    if (d == null || d > THRESH.anchorMaxM) add('נמוך', 'anchor-far', `מוקד כוח "${p.name_he}" רחוק ${d == null ? '>2000' : d.toFixed(0)} מ' מכל כביש אזורי (ייתכן שאין כביש גישה בנתונים)`, x, y); }
  R.anchors = a;
  // עקביות ITM ↔ WGS84: האם itm_e/itm_n בקובץ תואם lat/lon (בדיקת דגימה על כל הקובץ)
  const dev = gj.features.map(f => { const p = f.properties, q = ITM.wgs84ToItm(p.lat, p.lon); return Math.hypot(q.E - p.itm_e, q.N - p.itm_n); }).sort((a, b) => a - b);
  R.itmVsWgs = { n: dev.length, p50: +pct(dev, .5).toFixed(1), max: +dev[dev.length - 1].toFixed(1), over100m: dev.filter(v => v > 100).length };
  if (dev[dev.length - 1] > 100) add('בינוני', 'itm-wgs', `פער ITM↔WGS84 במוקדי כוח עד ${dev[dev.length - 1].toFixed(0)} מ'`);
}

// ---- 7. היררכיה: כל שם רחוב אמור לשמור על סוג עקבי; ספירת שמות עם סוגים מעורבים (עיר)
{
  const byName = new Map(); for (const r of city.roads) { if (!r.n) continue; const s = byName.get(r.n) || new Set(); s.add(r.c); byName.set(r.n, s); }
  const mixed = [...byName].filter(([, s]) => s.size > 1);
  R.nameClassMix = { names: byName.size, mixed: mixed.length, examples: mixed.slice(0, 8).map(([n, s]) => n + ':' + [...s].sort().join('/')) };
}

R.issues = issues.sort((a, b) => ['גבוה', 'בינוני', 'נמוך'].indexOf(a.sev) - ['גבוה', 'בינוני', 'נמוך'].indexOf(b.sev));
R.issueCounts = issues.reduce((m, i) => (m[i.sev + '|' + i.kind] = (m[i.sev + '|' + i.kind] || 0) + 1, m), {});

const ji = process.argv.indexOf('--json'); if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(R, null, 1));
const sh = Object.assign({}, R); delete sh.issues; delete sh.anchors; console.log(JSON.stringify(sh, null, 1));
if (process.argv.includes('--strict')) {
  const fails = [];
  if (R.align.p50 > THRESH.alignP50) fails.push('align p50');
  if (R.align.within3m < THRESH.alignedShare) fails.push('aligned share');
  if (R.dangling.city.rate > THRESH.cityDangleRate) fails.push('city dangling rate');
  if (R.dangling.region.rate > THRESH.regDangleRate) fails.push('region dangling rate');
  if (R.duplicates.city.sameClass > THRESH.cityDupSameClass || R.duplicates.region.sameClass > THRESH.regDupSameClass) fails.push('same-class duplicates');
  if (fails.length) { console.error('FAIL: ' + fails.join(', ')); process.exit(1); }
  console.log('PASS');
}
