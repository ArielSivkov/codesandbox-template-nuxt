// build_fill.mjs – מילוי שטחים ריקים בתוך גבולות אריחי אשדוד (עבודה B).
// node build_fill.mjs [--procgen 1] [--out ../../world/data/gapfill/ashdod-fill-v1.json.gz]
//
// קלט: אריחי העולם (tiles/v + tiles/t, מבוססי OSM) · cache/overture_ashdod.json (בנייני Overture, ODbL) ·
//      cache/overture_ashdod_land_use.json (שימושי קרקע Overture, ODbL) – מורידים עם fetch_overture.py.
// שלבים:
//  1. השוואה: כל בניין Overture מסווג "קיים" (אותו מזהה OSM, או חפיפה ≥ 20% / מרכז בתוך בניין קיים) או "חסר".
//  2. מילוי: בניין חסר נכנס כרשומת אריח רגילה (אותו קידוד כמו tiles/v) עם מקור משוער: src 'V' (גובה/קומות מ-Overture)
//     או 'N' (חציון גבהי השכנים באריחים) · ביטחון 3 (נמוך) · σ רחב. בכרטיס הבניין: "משוער" + פירוט מקור.
//  3. מילוי פרוצדורלי (low-detail): בתוך שימוש קרקע residential של Overture, תאים של 40 מ' בלי שום בניין (גם אחרי שלב 2)
//     ורחוקים מכביש → בלוק פשוט, src 'R' (כלל אצבע), ביטחון 3.
// הגנות: לא נוגעים בשום רשומה קיימת. בניין מילוי שמכיל נקודה מדודה (שכבה 13 של העירייה, 17 המגדלים, height-overrides)
//        או חופף בניין קיים – נפסל. לא על הים, רק באריחים שקיימים במניפסט.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), TWIN = path.resolve(HERE, '../../..'), WORLD = path.join(TWIN, 'integration/world');
const ITM = require(path.join(WORLD, 'js/itm.js'));
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const OUT = opt('out', path.join(WORLD, 'data/gapfill/ashdod-fill-v1.json.gz'));
const PROCGEN = opt('procgen', '1') !== '0';
const BEACH_M = +opt('beach-m', '180'), BEACH_H = 4;   // רצועת החוף (מ' מתא ים) ותקרת גובה למבני מילוי עליה
const OFF = ITM.SAMPLE_OFFSET; const SEA = -32768, OUT_V = -32767, NT = 41, STEP = 25, TILE = 1000;

// ---------------------------------------------------------------- גאומטריה
export function area(p) { let s = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } return s / 2; }
export function pip(p, x, y) { let c = false; const n = p.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
export function centroid(p) { const n = p.length / 2; let a = 0, cx = 0, cy = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, f = p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; a += f; cx += (p[i * 2] + p[j * 2]) * f; cy += (p[i * 2 + 1] + p[j * 2 + 1]) * f; }
  if (Math.abs(a) < 1e-9) { let sx = 0, sy = 0; for (let i = 0; i < n; i++) { sx += p[i * 2]; sy += p[i * 2 + 1]; } return [sx / n, sy / n]; } return [cx / (3 * a), cy / (3 * a)]; }
export function bbox(p) { let a = 1e18, b = 1e18, c = -1e18, d = -1e18; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.min(b, p[i + 1]); c = Math.max(c, p[i]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; }
/** שבר החפיפה של a עם איחוד הפוליגונים ב-others – דגימת רשת של ~64 נקודות בתוך a */
export function overlapFrac(a, others) {
  const [x0, y0, x1, y1] = bbox(a), k = 8; let inA = 0, hit = 0;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const x = x0 + (i + 0.5) * (x1 - x0) / k, y = y0 + (j + 0.5) * (y1 - y0) / k; if (!pip(a, x, y)) continue; inA++; if (others.some(o => pip(o, x, y))) hit++; }
  if (!inA) { const [cx, cy] = centroid(a); return others.some(o => pip(o, cx, cy)) ? 1 : 0; }
  return hit / inA;
}
export function encodeRing(p, ox, oy) { const r = []; let x = Math.round(ox * 10), y = Math.round(oy * 10); for (let i = 0; i < p.length; i += 2) { const X = Math.round(p[i] * 10), Y = Math.round(p[i + 1] * 10); r.push(X - x, Y - y); x = X; y = Y; } return r; }
function decodeRing(r, ox, oy) { const a = []; let x = ox, y = oy; for (let i = 0; i < r.length; i += 2) { x += r[i] / 10; y += r[i + 1] / 10; a.push(x, y); } return a; }
function median(a) { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// אינדקס מרחבי פשוט (תאים של 64 מ')
class Grid { constructor(c = 64) { this.c = c; this.m = new Map(); }
  add(it, bb) { for (let x = Math.floor(bb[0] / this.c); x <= Math.floor(bb[2] / this.c); x++) for (let y = Math.floor(bb[1] / this.c); y <= Math.floor(bb[3] / this.c); y++) { const k = x + ',' + y; if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(it); } }
  near(bb, pad = 0) { const s = new Set(); for (let x = Math.floor((bb[0] - pad) / this.c); x <= Math.floor((bb[2] + pad) / this.c); x++) for (let y = Math.floor((bb[1] - pad) / this.c); y <= Math.floor((bb[3] + pad) / this.c); y++) for (const it of this.m.get(x + ',' + y) || []) s.add(it); return [...s]; } }

// ---------------------------------------------------------------- טעינה
function loadTiles() {
  const man = JSON.parse(fs.readFileSync(path.join(WORLD, 'data/cities/ashdod/manifest.json'), 'utf8')), tiles = new Map();
  for (const key of man.tiles) {
    const v = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WORLD, 'data/tiles/v', key + '.json.gz'))));
    const tb = zlib.gunzipSync(fs.readFileSync(path.join(WORLD, 'data/tiles/t', key + '.bin.gz'))); const z = new Int16Array(tb.buffer.slice(tb.byteOffset + 20, tb.byteOffset + 20 + NT * NT * 2));
    tiles.set(key, { key, v, z, ox: v.o[0], oy: v.o[1] });
  }
  return { man, tiles };
}
function terrainAt(t, E, N) { const k = Math.round((E - t.ox) / STEP), r = Math.round((t.oy + TILE - N) / STEP); if (k < 0 || r < 0 || k >= NT || r >= NT) return null; return t.z[r * NT + k]; }

export function build() {
  const { man, tiles } = loadTiles();
  const ex = [], gEx = new Grid(), osmIds = new Set(), roads = new Grid(32);
  for (const t of tiles.values()) {
    for (const b of t.v.b) { if (!b.r || !b.r[0]) continue; const p = decodeRing(b.r[0], t.ox, t.oy); const it = { id: b.i, p, bb: bbox(p), h: b.h / 10, a: b.a, z: b.z, f: b.f, tile: t.key }; ex.push(it); gEx.add(it, it.bb); osmIds.add(b.i); }
    for (const r of t.v.rd || []) { const p = decodeRing(r.r, t.ox, t.oy); for (let i = 0; i + 3 < p.length; i += 2) { const seg = [p[i], p[i + 1], p[i + 2], p[i + 3]]; roads.add(seg, [Math.min(seg[0], seg[2]), Math.min(seg[1], seg[3]), Math.max(seg[0], seg[2]), Math.max(seg[1], seg[3])]); } }
  }
  // נקודות מדודות שאסור לכסות (שכבה 13 / 17 מגדלים / height-overrides לפי מזהה)
  const L13 = JSON.parse(fs.readFileSync(path.join(TWIN, 'data/ashdod_gis_layer13_fused_v051_b33.json'), 'utf8')).buildings;
  const TW = JSON.parse(fs.readFileSync(path.join(TWIN, 'data/ashdod_17_towers_v041_rc2.json'), 'utf8')).towers;
  // מסגרת הקואורדינטות של שכבה 13: בודקים אמפירית (אמיתי או דגימה) – זו שבה יותר נקודות נופלות בתוך בניינים
  const inside = (E, N) => gEx.near([E, N, E, N]).some(o => pip(o.p, E, N));
  const smp = L13.filter((_, i) => i % 50 === 0); const fr = d => smp.filter(r => inside(r[0] - d[0], r[1] - d[1])).length / smp.length;
  const fReal = fr([OFF.dE, OFF.dN]), fSample = fr([0, 0]); const l13off = fReal >= fSample ? [OFF.dE, OFF.dN] : [0, 0];
  const prot = new Grid(32); const protPts = [];
  for (const r of L13) { const E = r[0] - l13off[0], N = r[1] - l13off[1]; const q = [E, N]; protPts.push(q); prot.add(q, [E, N, E, N]); }
  for (const t of TW) if (Number.isFinite(t.itm_e)) { const E = t.itm_e - OFF.dE, N = t.itm_n - OFF.dN, q = [E, N]; protPts.push(q); prot.add(q, [E, N, E, N]); }
  const hovIds = new Set(); for (const f of fs.readdirSync(path.join(TWIN, 'data/height-overrides'))) { try { for (const b of JSON.parse(fs.readFileSync(path.join(TWIN, 'data/height-overrides', f), 'utf8')).buildings || []) hovIds.add(b.id); } catch (_) {} }

  const OV = JSON.parse(fs.readFileSync(path.join(HERE, 'cache/overture_ashdod.json'), 'utf8'));
  const tileOf = (E, N) => Math.floor(E / TILE) + '_' + Math.floor(N / TILE);
  // מרחק מהים (תאי SEA ברשת הקרקע של האריחים, 25 מ'): על החוף מבני Overture הם קיוסקים/מבני שירות – לא 13 מ' של השכנים מהעיר
  // (צילומי 12.12 ליד הנמל: רצועת חול 80–120 מ' בלי מבנים גבוהים; לפני התיקון עמדו שני בנייני מילוי 6/13 מ' על החול)
  const gSea = new Grid(64); for (const t of tiles.values()) for (let r = 0; r < NT; r++) for (let k = 0; k < NT; k++) if (t.z[r * NT + k] === SEA) { const q = [t.ox + k * STEP, t.oy + TILE - r * STEP]; gSea.add(q, [q[0], q[1], q[0], q[1]]); }
  const seaDist = (E, N) => { let best = 1e9; for (const q of gSea.near([E, N, E, N], BEACH_M + 30)) best = Math.min(best, Math.hypot(q[0] - E, q[1] - N)); return best; };
  const stats = { overture_total: OV.buildings.length, tiles_buildings: ex.length, layer13_frame: fReal >= fSample ? 'real ITM' : 'sample', layer13_in_buildings_frac: { real: +fReal.toFixed(3), sample: +fSample.toFixed(3) },
    matched_osm_id: 0, matched_overlap: 0, beach_capped: 0, missing: 0, rejected: { outside_tiles: 0, sea: 0, tiny: 0, huge: 0, protected_point: 0, overlaps_fill: 0 }, filled: 0, filled_by_source: {}, filled_height_src: {}, procgen: 0, filled_area_m2: 0, procgen_area_m2: 0, per_tile: {} };
  const fill = [], gFill = new Grid();
  for (const o of OV.buildings) {
    const rec = String(o.rec || ''), m = /^([wr])(\d+)/.exec(rec);
    if (o.src === 'OpenStreetMap' && m && osmIds.has(m[1] + m[2])) { stats.matched_osm_id++; continue; }
    const p = []; for (const [lon, lat] of o.ring) { const it = ITM.wgs84ToItm(lat, lon); p.push(it.E - OFF.dE, it.N - OFF.dN); }
    if (p.length > 2 && Math.abs(p[0] - p[p.length - 2]) < 0.05 && Math.abs(p[1] - p[p.length - 1]) < 0.05) p.splice(-2, 2);
    if (p.length < 6) continue;
    const a = Math.abs(area(p)), bb = bbox(p), near = gEx.near(bb, 2).map(x => x.p);
    if (near.length && overlapFrac(p, near) >= 0.2) { stats.matched_overlap++; continue; }
    stats.missing++;
    const [cx, cy] = centroid(p), key = tileOf(cx, cy), t = tiles.get(key);
    if (!t) { stats.rejected.outside_tiles++; continue; }
    if (a < 15) { stats.rejected.tiny++; continue; }
    if (a > 30000) { stats.rejected.huge++; continue; }
    const tz = terrainAt(t, cx, cy); if (tz === SEA) { stats.rejected.sea++; continue; }
    if (prot.near(bb, 1).some(q => pip(p, q[0], q[1]))) { stats.rejected.protected_point++; continue; }
    const fn = gFill.near(bb, 1).map(x => x.p); if (fn.length && overlapFrac(p, fn) >= 0.2) { stats.rejected.overlaps_fill++; continue; }
    // גובה: Overture → קומות Overture → חציון שכנים (בניינים קיימים ברדיוס 150 מ' בגודל דומה)
    let h, s, hs, src;
    if (Number.isFinite(o.height) && o.height > 2 && o.height < 200) { h = o.height; s = Math.max(2, h * 0.15); hs = 'Overture height'; src = 'V'; }
    else if (Number.isFinite(o.num_floors) && o.num_floors > 0 && o.num_floors < 60) { h = o.num_floors * 3 + 1; s = 3; hs = 'Overture num_floors'; src = 'V'; }
    else {
      const nb = gEx.near([cx - 150, cy - 150, cx + 150, cy + 150]).filter(x => Math.hypot(centroid(x.p)[0] - cx, centroid(x.p)[1] - cy) < 150);
      const sim = nb.filter(x => x.a > a / 2.5 && x.a < a * 2.5 && !hovIds.has(x.id)); const pool = (sim.length >= 3 ? sim : nb).map(x => x.h).filter(Number.isFinite);
      h = pool.length ? median(pool) : (a < 200 ? 4 : 10); if (a < 60) h = Math.min(h, 4);   // מחסן/מבנה עזר קטן
      const q = pool.length >= 4 ? [...pool].sort((x, y) => x - y) : null; s = q ? Math.max(3, (q[Math.floor(q.length * 0.75)] - q[Math.floor(q.length * 0.25)]) / 1.35) : 6; hs = pool.length ? `חציון ${pool.length} שכנים` : 'ברירת מחדל'; src = 'N';
    }
    h = Math.max(3, Math.min(h, 80));
    const beach = seaDist(cx, cy) < BEACH_M; if (beach && h > BEACH_H) { h = BEACH_H; s = 1.5; hs += ` → מבנה חוף (עד ${BEACH_M} מ' מהים): קומה אחת`; stats.beach_capped++; }
    const f = Math.max(1, Math.round((h - 1) / 3));
    const z = tz != null && tz !== SEA && tz !== OUT_V ? tz : (gEx.near([cx - 60, cy - 60, cx + 60, cy + 60])[0] || {}).z ?? 30;
    const id = 'ovt:' + String(o.id).replace(/-/g, '').slice(0, 16);
    const r = { i: id, t: o.class || '', n: o.name || '', a: +a.toFixed(1), z, r: [encodeRing(p, t.ox, t.oy)], h: Math.round(h * 10), s: Math.round(s * 10), f, fl: Math.max(1, Math.round((h - s - 1) / 3)), fh: Math.max(1, Math.round((h + s - 1) / 3)), src, c: 3, u: src, x: '',
      note: `מילוי פערים (משוער): טביעה מ-Overture Maps – ${o.src === 'Microsoft ML Buildings' ? 'Microsoft ML Buildings (זיהוי ממוחשב מתצלום אוויר)' : o.src || 'לא ידוע'}, ODbL; גובה: ${hs}. לא נמדד.` };
    const it = { p, bb, rec: r, key }; fill.push(it); gFill.add(it, bb);
    stats.filled++; stats.filled_area_m2 += a; stats.filled_by_source[o.src] = (stats.filled_by_source[o.src] || 0) + 1; stats.filled_height_src[src] = (stats.filled_height_src[src] || 0) + 1;
  }
  // ---------------------------------------------------------------- מילוי פרוצדורלי בתוך שימוש קרקע למגורים
  const proc = [];
  let LU = null; try { LU = JSON.parse(fs.readFileSync(path.join(HERE, 'cache/overture_ashdod_land_use.json'), 'utf8')).buildings; } catch (_) {}
  stats.land_use = { polygons: LU ? LU.length : 0, residential: 0, residential_area_m2: 0, empty_cells_40m: 0, empty_in_other_landuse: 0, empty_sparse: 0, by_subtype: {} };
  if (LU) for (const lu of LU) stats.land_use.by_subtype[lu.subtype] = (stats.land_use.by_subtype[lu.subtype] || 0) + 1;
  if (PROCGEN && LU) {
    // פוליגונים שאינם מגורים (פארק, מגרש, בית ספר, בנייה, חקלאות...) – תא בתוכם לא מקבל בניין סמלי
    const gNon = new Grid(128), toS = lu => { const p = []; for (const [lon, lat] of lu.ring) { const it = ITM.wgs84ToItm(lat, lon); p.push(it.E - OFF.dE, it.N - OFF.dN); } return p; };
    for (const lu of LU) { if (/residential/.test(lu.subtype || '')) continue; const p = toS(lu), it = { p, bb: bbox(p) }; gNon.add(it, it.bb); }
    const dense = (cx, cy) => [...gEx.near([cx - 80, cy - 80, cx + 80, cy + 80]), ...gFill.near([cx - 80, cy - 80, cx + 80, cy + 80])].filter(o => { const c = centroid(o.p); return Math.hypot(c[0] - cx, c[1] - cy) < 80; }).length;
    for (const lu of LU) {
      if (!/residential/.test(lu.subtype || '') && !/residential|apartments/.test(lu.class || '')) continue;
      const p = []; for (const [lon, lat] of lu.ring) { const it = ITM.wgs84ToItm(lat, lon); p.push(it.E - OFF.dE, it.N - OFF.dN); }
      const bb = bbox(p), C = 40; stats.land_use.residential++; stats.land_use.residential_area_m2 += Math.abs(area(p));
      for (let x = Math.ceil(bb[0] / C) * C; x < bb[2]; x += C) for (let y = Math.ceil(bb[1] / C) * C; y < bb[3]; y += C) {
        const cx = x + C / 2, cy = y + C / 2; if (!pip(p, cx, cy)) continue;
        const key = tileOf(cx, cy), t = tiles.get(key); if (!t) continue; const tz = terrainAt(t, cx, cy); if (tz === SEA || tz === OUT_V) continue;
        const q = [cx - 25, cy - 25, cx + 25, cy + 25];
        if (gEx.near(q).some(o => o.bb[0] < q[2] && o.bb[2] > q[0] && o.bb[1] < q[3] && o.bb[3] > q[1])) continue;
        if (gFill.near(q).some(o => o.bb[0] < q[2] && o.bb[2] > q[0] && o.bb[1] < q[3] && o.bb[3] > q[1])) continue;
        if (prot.near(q).length) continue;
        if (roads.near([cx - 14, cy - 14, cx + 14, cy + 14]).length) continue;
        stats.land_use.empty_cells_40m++;
        if (gNon.near([cx, cy, cx, cy]).some(o => pip(o.p, cx, cy))) { stats.land_use.empty_in_other_landuse++; continue; }   // פארק/מגרש/בית ספר – לא חור בנתונים
        if (dense(cx, cy) < 8) { stats.land_use.empty_sparse++; continue; }   // אין רקמה בנויה סביב – כנראה שטח פתוח/חולות, לא בניין חסר
        const hs = hashStr(key + ':' + x + ':' + y), w = 12 + (hs % 8), d = 10 + ((hs >> 4) % 6), ang = ((hs >> 8) % 90) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
        const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].flatMap(([u, v]) => [cx + u * ca - v * sa, cy + u * sa + v * ca]);
        const nb = gEx.near([cx - 200, cy - 200, cx + 200, cy + 200]).map(o => o.h).filter(Number.isFinite); const h = Math.max(4, Math.min(nb.length ? median(nb) : 10, 25)), f = Math.max(1, Math.round((h - 1) / 3));
        const id = 'proc:' + key + ':' + x + ':' + y;
        const r = { i: id, t: '', n: '', a: w * d, z: tz, r: [encodeRing(pts, t.ox, t.oy)], h: Math.round(h * 10), s: 60, f, fl: 1, fh: Math.max(f + 2, 2), src: 'R', c: 3, u: 'R', x: '', proc: 1,
          note: 'מילוי פרוצדורלי ברמת פירוט נמוכה (משוער): אזור מגורים לפי Overture land_use בלי בניין במפה – בניין סמלי בגובה חציון השכנים, לא בניין אמיתי מזוהה.' };
        const it = { p: pts, bb: bbox(pts), rec: r, key }; proc.push(it); gFill.add(it, it.bb); stats.procgen++; stats.procgen_area_m2 += w * d;
      }
    }
  }
  const byTile = {};
  for (const it of [...fill, ...proc]) { (byTile[it.key] = byTile[it.key] || []).push(it.rec); stats.per_tile[it.key] = (stats.per_tile[it.key] || 0) + 1; }
  stats.filled_area_m2 = Math.round(stats.filled_area_m2); stats.procgen_area_m2 = Math.round(stats.procgen_area_m2); stats.land_use.residential_area_m2 = Math.round(stats.land_use.residential_area_m2);
  // שטח בנוי בתוך גבולות האריחים: לפני ואחרי
  stats.built_area_m2_before = Math.round(ex.reduce((s, x) => s + Math.abs(area(x.p)), 0)); stats.built_area_m2_after = stats.built_area_m2_before + stats.filled_area_m2 + stats.procgen_area_m2;
  return { v: 1, made: new Date().toISOString().slice(0, 10), frame: 'אריחי הדגימה של אשדוד (ITM אמיתי − SAMPLE_OFFSET), קידוד רשומות זהה ל-tiles/v',
    license: 'ODbL 1.0 – Overture Maps Foundation (release ' + (OV.release || '?') + '), כולל © תורמי OpenStreetMap ו-Microsoft ML Buildings. ראו overturemaps.org/attribution',
    rules: 'רשומות חדשות בלבד; אף רשומה קיימת לא משתנה; לא מכסים נקודה מדודה (שכבה 13, 17 מגדלים). src V/N/R · c=3 → בכרטיס "משוער"',
    stats, tiles: byTile };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const res = build(); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, zlib.gzipSync(JSON.stringify(res), { level: 9 })); fs.writeFileSync(OUT.replace(/\.json\.gz$/, '.stats.json'), JSON.stringify(res.stats, null, 1));
  const s = res.stats; console.log(JSON.stringify({ ...s, per_tile: Object.keys(s.per_tile).length + ' tiles' }, null, 1)); console.log('→', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB');
}
