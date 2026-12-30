/* 54-data-overlays — שכבות נתונים בלבד, בלי לגעת ב-js/world.js:
 *  1. מילוי פערים (data/gapfill/ashdod-fill-v1.json.gz, נבנה ב-tools/gapfill/build_fill.mjs): בניינים שחסרים במפת OSM של האריחים
 *     ונמצאו ב-Overture Maps (ODbL), ומעט מילוי פרוצדורלי. הרשומות מצורפות לרשומות האריח (אותו קידוד) כשהאריח נטען,
 *     עם src V/N/R וביטחון 3 → בכרטיס הבניין "משוער", ושורת "פירוט מקור" (YZ_BOVR[id].note). אף רשומה קיימת לא משתנה.
 *  2. עקיפות photoloop (data/overrides/photoloop-v1.json, נכתב רק ע"י tools/photomatch/apply_safe.py): גובה/קומות/טיפוס
 *     דרך YZ_BOVR, וחומר חזית (m) דרך world.providers.buildingHints. בניין עם גובה מדוד (src M/O/Q, שכבה 13, 17 המגדלים)
 *     לא מקבל עקיפה – הכלי מסנן, וכאן נבדק שוב.
 *  3. גבהים אזוריים משוערים (data/overrides/area-heights-v1.json.gz, נכתב ע"י tools/area-heights.py, 13.12): רק לבניינים
 *     עם src R, בעדיפות הנמוכה ביותר – לא דורס שום עקיפה קיימת (photoloop, רחוב חי, מועדון השחמט). כיבוי: ?areah=0.
 *  4. קומות וגבהים שמופו ב-OpenStreetMap (data/overrides/levels-osm-v1.json, נכתב ע"י tools/levels-osm.js מהמטמון המקומי של
 *     Overture, ODbL, 29.12): גובה = גובה ממופה (src H) או קומות × 3.1 מ' (src L). גובר על כלל האצבע ועל ההערכה האזורית; לא גובר על
 *     עקיפה ידנית (photoloop, רחוב חי, מועדון השחמט) ולא על גובה מדוד – חוץ ממקרה אחד: המפה גבוהה מהמדידה (2015 בערך) ב-3 קומות
 *     ומעלה = מגדל שנבנה אחרי המדידה, ואז המפה גוברת. כיבוי: ?levels=0 · בלי החריג: ?levels=safe.
 * כיבוי: ?gapfill=0 · ?photoloop=0. בדיקת מועמד (tools/photoloop.mjs): ?plfile=<שם>.json – קובץ אחר מאותה תיקייה data/overrides.
 * תקלה בטעינה = העולם ממשיך בלי השכבה (אזהרה בלבד).
 */
(function () {
  'use strict';
  const WIN = window, qs = new URLSearchParams(location.search);
  const ON_FILL = qs.get('gapfill') !== '0', ON_PL = qs.get('photoloop') !== '0', ON_AH = qs.get('areah') !== '0', LVQ = qs.get('levels'), ON_LV = LVQ !== '0';
  const S = WIN.YZ_DATA_OVERLAYS = { fill: { on: ON_FILL, tiles: 0, added: 0, errors: 0 }, photoloop: { on: ON_PL, entries: 0, applied: 0, skipped: [] }, areah: { on: ON_AH, entries: 0, applied: 0 }, levels: { on: ON_LV, entries: 0, applied: 0, overMeasured: 0, keptMeasured: 0, keptManual: 0 }, ready: null };
  const baseFetch = WIN.fetch && WIN.fetch.bind(WIN);
  if (!baseFetch) return;
  const here = (p) => new URL(p, document.baseURI).href;
  async function getJSON(url, init) {
    // אריחים: אותה מדיניות מטמון/ביטול כמו הבקשה המקורית (init.signal); קבצי ה-overlay עצמם: מטמון רגיל של הדפדפן (לא no-cache)
    const r = await baseFetch(url, init && typeof init === 'object' ? init : undefined); if (!r.ok) return null;
    let buf = await r.arrayBuffer(); const u = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    if (u[0] === 0x1f && u[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return JSON.parse(new TextDecoder().decode(buf));
  }
  const bovr = () => { try { if (!WIN.YZ_BOVR || typeof WIN.YZ_BOVR !== 'object') WIN.YZ_BOVR = {}; return Object.isFrozen(WIN.YZ_BOVR) ? null : WIN.YZ_BOVR; } catch (_) { return null; } };
  const MEASURED = /^[MOQ]$/;

  const pFill = ON_FILL ? getJSON(here('data/gapfill/ashdod-fill-v1.json.gz')).catch(e => { console.warn('gapfill', e.message); return null; }) : Promise.resolve(null);
  const PLF = /^[\w.-]+\.json$/.test(qs.get('plfile') || '') ? qs.get('plfile') : 'photoloop-v1.json';
  const pPL = ON_PL ? getJSON(here('data/overrides/' + PLF)).catch(() => null) : Promise.resolve(null);
  const pLV = ON_LV ? getJSON(here('data/overrides/levels-osm-v1.json')).catch(() => null) : Promise.resolve(null);
  const pAH = ON_AH ? getJSON(here('data/overrides/area-heights-v1.json.gz')).catch(() => null) : Promise.resolve(null);

  // עקיפות photoloop → YZ_BOVR (לפני פענוח האריחים: בקשות האריחים ממתינות ל-S.ready)
  pPL.then(d => {
    if (!d || !Array.isArray(d.buildings)) return; const ov = bovr(); S.photoloop.entries = d.buildings.length; const mats = {};
    for (const e of d.buildings) {
      if (!e || !e.id || e.measured || MEASURED.test(e.before_src || '')) { S.photoloop.skipped.push(e && e.id); continue; }
      if (ov && (e.h || e.f || e.ty)) {
        const cur = ov[e.id]; if (cur && cur.s > 0 && MEASURED.test(cur.src || '')) { S.photoloop.skipped.push(e.id); continue; }   // גובה מדוד שכבר נטען – לא דורסים
        ov[e.id] = Object.assign({}, cur || {}, e.h ? { h: e.h, s: e.s || 3, src: 'P', c: 2 } : {}, e.f ? { f: e.f } : {}, e.ty ? { ty: e.ty } : {}, { note: 'photoloop: ' + (e.why || 'הערכה מתמונה, לא מדידה') });
      }
      if (e.m != null) mats[e.id] = e.m;
      S.photoloop.applied++;
    }
    if (Object.keys(mats).length) {
      const hook = () => { const w = WIN.YZW && WIN.YZW.world; if (!w || !w.providers) return false; const prev = w.providers.buildingHints;
        w.providers.buildingHints = (id, b, tk) => { let base = null; try { base = typeof prev === 'function' ? prev(id, b, tk) : prev && typeof prev.get === 'function' ? prev.get(id) : prev ? prev[id] : null; } catch (_) { base = null; }
          return Object.prototype.hasOwnProperty.call(mats, id) ? Object.assign({}, base || {}, { m: mats[id], src: 'photoloop' }) : base; };
        return true; };
      if (!hook()) { let n = 0; const iv = setInterval(() => { if (hook() || ++n > 200) clearInterval(iv); }, 100); }
    }
  });

  // גבהים אזוריים: אחרי photoloop (ה-then שלו נרשם קודם) ואחרי כל סקריפטי ה-defer (DOMContentLoaded) – lab/19-sean-heights
  // נטען אחרינו ונותן עדיפות לרשומות קיימות, אז בלי ההמתנה גובה משוער היה יכול לגבור על גובה מדוד (מרוץ טעינה).
  // רק איפה שאין עקיפה. בניין מדוד (O/M) נמוך (עד 10.5 מ') בשכונת וילות: מקבל רק טיפוס (וילה/גג שטוח), הגובה המדוד לא משתנה.
  const domReady = document.readyState === 'loading' ? new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
  // קומות ממופות (OSM): אותה המתנה (אחרי photoloop, הרחוב החי, מועדון השחמט והגבהים המדודים), ולפני ההערכה האזורית.
  const NEWER_M = 9.3;   // 3 קומות: מפה גבוהה מהמדידה בפער כזה = נבנה אחרי המדידה
  const applyLevels = (d) => {
    if (!d || !Array.isArray(d.buildings)) return; const ov = bovr(); if (!ov) return; const L = S.levels; L.entries = d.buildings.length;
    const LS = WIN.YZ_LIVESTREET && WIN.YZ_LIVESTREET.buildings && typeof WIN.YZ_LIVESTREET.buildings === 'object' ? WIN.YZ_LIVESTREET.buildings : null;
    for (const e of d.buildings) {
      if (!e || !e.id || !(e.h >= 3 && e.h <= 200) || !(e.f >= 1)) continue;
      if (LS && Object.prototype.hasOwnProperty.call(LS, e.id)) { L.keptManual++; continue; }
      const cur = Object.prototype.hasOwnProperty.call(ov, e.id) ? ov[e.id] : null; let over = false;
      if (cur && (cur.hide || cur.h > 0)) {
        if (cur.hide || !MEASURED.test(cur.src || '')) { L.keptManual++; continue; }
        if (LVQ === 'safe' || !(e.h - cur.h >= NEWER_M)) { L.keptMeasured++; continue; }
        over = true; L.overMeasured++;
      }
      const src = e.src === 'H' ? 'H' : 'L';
      ov[e.id] = Object.freeze({ h: e.h, f: e.f, s: e.s > 0 ? e.s : 2, src, c: 2, ty: cur && !over ? cur.ty : undefined,
        note: (cur && cur.note && !over ? cur.note + ' · ' : '') + (src === 'H' ? 'גובה וקומות ממופים ב-OpenStreetMap' : 'קומות ממופות ב-OpenStreetMap × 3.1 מ\'') + ' (ODbL, דרך Overture) – לא מדידה'
          + (over ? '; המדידה הישנה (' + cur.h + ' מ\') נמוכה ב-3 קומות ומעלה – הבניין נבנה אחריה' : '') });
      L.applied++;
    }
  };
  const pAHdone = Promise.all([pPL, pAH, domReady, pLV]).then(([, d, , lv]) => {
    try { applyLevels(lv); } catch (e) { console.warn('levels', e && e.message); }
    if (!d || !Array.isArray(d.buildings)) return; const ov = bovr(); if (!ov) return; S.areah.entries = d.buildings.length; S.areah.typed = 0;
    const hints = S.areah.hints = new Map();
    const LS = WIN.YZ_LIVESTREET && WIN.YZ_LIVESTREET.buildings && typeof WIN.YZ_LIVESTREET.buildings === 'object' ? WIN.YZ_LIVESTREET.buildings : null, TYON = qs.get('areaty') !== '0';   // לתוסף הבניינים (adapters/54b-area-typology.js): טיפוס + גג בלבד, בלי גובה
    for (const e of d.buildings) {
      if (!e || !e.id || !(e.h > 0) || e.h > 80) continue;
      if (LS && Object.prototype.hasOwnProperty.call(LS, e.id)) continue;   // רחוב חי (תצפית שטח) גובר
      const cur0 = Object.prototype.hasOwnProperty.call(ov, e.id) ? ov[e.id] : null;
      if (e.k === 'villa' && (!cur0 || (/^[MOHL]$/.test(cur0.src || '') && cur0.h > 0 && cur0.h <= 10.5))) hints.set(e.id, { ty: 'villa', rs: e.ty === 'villa' ? 'hip' : 'flat' });
      if (Object.prototype.hasOwnProperty.call(ov, e.id)) {
        const cur = ov[e.id];
        if (TYON && e.k === 'villa' && cur && !cur.ty && /^[MOHL]$/.test(cur.src || '') && cur.h > 0 && cur.h <= 10.5) {
          ov[e.id] = Object.freeze(Object.assign({}, cur, { ty: 'villa', note: (cur.note ? cur.note + ' · ' : '') + 'טיפוס (וילה/גג) לפי השכונה – הערכה' })); S.areah.typed++; }
        continue;
      }
      // σ 3 מ' (צוות אדום: ±1.5 היה צר מדי), מקור N = "בניינים שכנים" → בכרטיס "משוער, לא נמדד"
      ov[e.id] = { h: e.h, f: e.f, s: 3.0, src: 'N', c: 3, ty: TYON ? 'villa' : undefined, note: 'הערכה לפי צורת הבניין והשכונה (שכונת וילות, 13.12) – לא מדידה' }; S.areah.applied++;
    }
  }).catch(() => null);
  S.ready = Promise.all([pFill, pPL, pAHdone]);

  const RX = /\/tiles\/v\/(\d+_\d+)\.json\.gz(\?|$)/;
  WIN.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input && input.url;
    const m = url && RX.exec(url);
    if (!m) return baseFetch(input, init);
    return S.ready.then(([fill]) => {
      const add = fill && fill.tiles && fill.tiles[m[1]];
      if (!add || !add.length) return baseFetch(input, init);
      return getJSON(url, init).then(v => {
        if (!v || !Array.isArray(v.b)) return baseFetch(input, init);
        const ov = bovr(), have = new Set(v.b.map(b => b.i));
        for (const r0 of add) { if (have.has(r0.i)) continue; const r = Object.assign({}, r0); const note = r.note; delete r.note; v.b.push(r);
          if (ov && note && !ov[r.i]) ov[r.i] = { note }; }
        S.fill.tiles++; S.fill.added += add.length;
        return new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }).catch(e => { S.fill.errors++; console.warn('gapfill tile', m[1], e.message); return baseFetch(input, init); });
    });
  };
})();
