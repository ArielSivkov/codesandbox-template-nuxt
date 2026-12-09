// אילו בניינים רואים בצילום: מיקום GPS + כיוון מצפן + שדה ראייה → בניינים מהאריחים, עם מיקום אופקי בתמונה (% משמאל).
// קואורדינטות: GPS → ITM (GRS80 + Helmert, כמו itm.js במשחק) → מסגרת האריחים (sample) = ITM − (1507.82, 757.76), נמדד מ-7,386 בניינים ±0.56 מ'.
// הסתרה: חלוקה לפרוסות של 0.5°; כל פרוסה שייכת לבניין הקרוב ביותר בה. בניין "נראה" אם יש לו ≥ 4 פרוסות (2°).
export const OFFSET = Object.freeze([1507.82, 757.76]);
const D2R = Math.PI / 180;
const prop = (o, k) => { if (!o || typeof o !== 'object') return undefined; try { return o[k]; } catch (_) { return undefined; } };
// ITM: אותו קוד בדיוק כמו במשחק (js/itm.js נטען לפני הקובץ הזה ומגדיר globalThis.ITM)
export function wgs84ToItm(lat, lon) {
  if (!globalThis.ITM || typeof globalThis.ITM.wgs84ToItm !== 'function' || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { E: 0, N: 0 };
  try {
    const r = globalThis.ITM.wgs84ToItm(lat, lon);
    return (r && Number.isFinite(r.E) && Number.isFinite(r.N)) ? r : { E: 0, N: 0 };
  } catch (e) { return { E: 0, N: 0 }; }
}

function rings(b) { const r = prop(b, 'r'); if (!Array.isArray(r)) return []; return Array.isArray(r[0]) ? r : [r]; }
function dec(r, o) {
  if (!Array.isArray(r) || !Array.isArray(o) || o.length < 2 || !Number.isFinite(o[0]) || !Number.isFinite(o[1])) return [];
  const out = []; let x = o[0], y = o[1];
  for (let i = 0; i + 1 < r.length; i += 2) {
    const dx = r[i], dy = r[i + 1];
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return [];
    x += dx / 10; y += dy / 10; out.push([x, y]);
  }
  return out;
}

/** tiles: מפה key→tileJSON (במסגרת sample). מחזיר בניינים נראים משמאל לימין. */
export function visible(tiles, cam, opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const camE = prop(cam, 'E'), camN = prop(cam, 'N'), camHead = prop(cam, 'heading'), camHfov = prop(cam, 'hfov');
  if (!tiles || typeof tiles.values !== 'function' || !cam || !Number.isFinite(camE) || !Number.isFinite(camN) || !Number.isFinite(camHead) || !Number.isFinite(camHfov) || camHfov <= 0) return [];
  const oRange = prop(o, 'range');
  const R = (Number.isFinite(oRange) && oRange > 0) ? Math.min(50000, oRange) : 350, step = 0.5, hf = Math.min(179, camHfov), half = hf / 2, nb = Math.max(1, Math.ceil(hf / step));
  const headNorm = ((camHead % 360) + 360) % 360;
  const owner = new Array(nb).fill(null), dist = new Array(nb).fill(Infinity), B = new Map();
  for (const t of tiles.values()) {
    const bList = t && Array.isArray(prop(t, 'b')) ? prop(t, 'b') : [];
    const tO = prop(t, 'o');
    for (const b of bList) {
    const r0 = rings(b)[0];
    const P = dec(r0, tO); if (!P.length) continue;
    let cx = 0, cy = 0; for (const p of P) { cx += p[0]; cy += p[1]; } cx /= P.length; cy /= P.length;
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || Math.hypot(cx - camE, cy - camN) > R + 60) continue;
    for (let i = 0; i < P.length; i++) {   // דוגמים את הקירות כל ~2 מ'
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length], L = Math.hypot(x2 - x1, y2 - y1), k = Math.min(500, Math.max(1, Math.ceil(L / 2)));
      for (let j = 0; j <= k; j++) { const x = x1 + (x2 - x1) * j / k, y = y1 + (y2 - y1) * j / k, dx = x - camE, dy = y - camN, d = Math.hypot(dx, dy);
        if (d < 1 || d > R) continue; let rel = Math.atan2(dx, dy) / D2R - headNorm; rel = ((((rel + 180) % 360) + 360) % 360) - 180;
        if (rel < -half || rel >= half) continue; const s = Math.min(nb - 1, Math.max(0, Math.floor((rel + half) / step))); if (d < dist[s]) { dist[s] = d; owner[s] = b; } }
    }
    const bh = prop(b, 'h');
    B.set(b, { id: prop(b, 'i'), name: prop(b, 'n') || '', h: Number.isFinite(bh) ? bh / 10 : 0, f: prop(b, 'f') || null, cx, cy });
    }
  }
  const seen = new Map();
  owner.forEach((b, s) => { if (!b) return; const v = seen.get(b) || { s0: s, s1: s, d: Infinity, n: 0 }; v.s0 = Math.min(v.s0, s); v.s1 = Math.max(v.s1, s); v.d = Math.min(v.d, dist[s]); v.n++; seen.set(b, v); });
  return [...seen.entries()].filter(([, v]) => v.n >= 4).map(([b, v]) => { const i = B.get(b);
    // גובה הגג בזווית מעל קו העיניים (גובה עיניים 1.5 מ') – כדי לדעת אם הגג בתמונה
    const roofDeg = Math.atan2(i.h - 1.5, Math.max(0.1, v.d)) / D2R;
    return { id: i.id, name: i.name, dist_m: +v.d.toFixed(1), from_pct: Math.round(v.s0 / nb * 100), to_pct: Math.round((v.s1 + 1) / nb * 100), map_height_m: i.h, map_floors: i.f, roof_elev_deg: +roofDeg.toFixed(1) };
  }).sort((x, y) => x.from_pct - y.from_pct);
}
/** שדה ראייה אופקי ממוקד שקול 35 מ"מ ויחס התמונה (רוחב/גובה כפי שצולמה) */
export function hfovDeg(w, h, f35 = 24) {
  if (!Number.isFinite(w) || !Number.isFinite(h) || !(w > 0) || !(h > 0)) return 60;
  f35 = (Number.isFinite(f35) && f35 > 0) ? Math.max(1, Math.min(5000, f35)) : 24;
  const s = Math.max(w, h), wn = w / s, hn = h / s;
  const diag = Math.hypot(wn, hn);
  return 2 * Math.atan((wn / diag) * 21.63 / f35) / D2R;
}
