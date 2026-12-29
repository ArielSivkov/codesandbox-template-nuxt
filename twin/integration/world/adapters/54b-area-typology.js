/* 54b – טיפוס וגג לפי השכונה (13.12.2026), לתוסף הבניינים.
 * תוסף הבניינים (mods/plugins/buildings) מחליט וילה/בלוק/מגדל לפי קומות ושטח, ולא קורא את YZ_BOVR.ty. בית פרטי שגובהו
 * נמדד (כולל הגג) נספר כ-3 קומות ונבנה כבלוק בז' – בתמונות 13.12 ו-Mapillary אלה וילות.
 * כאן: רמז { ty:'villa', rs:'hip'|'flat' } לבניינים שבשכונת וילות (tools/area-heights.py, דרך 54-data-overlays).
 * 55% גג רעפים, 45% גג שטוח מודרני (לפי hash). בלי h/floors – גובה מדוד לא משתנה. עדיפות נמוכה: רמז קיים (רחוב חי, photoloop) גובר.
 * צבע הרעפים: מרקם הרעפים כהה (ממוצע sRGB 104,49,33) מול הטרקוטה בתמונות 13.12 – מכפיל צבע לחומר buildings.roofTile
 * (YZMAT, בלי לגעת בתוסף הבניינים). ?roofwarm=0 מכבה. מ-27.12 התוסף מכייל את הגוון בעצמו, והמכפיל פועל רק עם ?fronts=0.
 * כיבוי: ?areah=0 (כל השכבה) · ?areaty=0 (רק הטיפוס; גוון הרעפים נשאר) · ?roofwarm=0 (רק הגוון).
 * הרמז נושא basis:'shape' → בכרטיס "נגזר מהצורה" / "גג עם ארבעה שיפועים (משוער)", לא "נתון" (תיקון בתוסף הבניינים).
 */
(function () {
  'use strict';
  const WIN = window, YZW = WIN.YZW; if (!YZW || typeof YZW.register !== 'function') return;
  const qs = new URLSearchParams(location.search); if (qs.get('areah') === '0') return;
  const ON_TY = qs.get('areaty') !== '0';
  const S = WIN.YZAreaTypology = { hooked: false, hits: 0, err: null };
  function hook(world, api) {
    const O = WIN.YZ_DATA_OVERLAYS, H = O && O.areah && O.areah.hints;
    if (S.hooked || !H || !H.size || !world || !world.providers) return false;
    const prev = world.providers.buildingHints;
    const look = (id, b, tk) => !prev ? null : typeof prev === 'function' ? prev(id, b, tk) : (prev instanceof Map || typeof prev.get === 'function') ? prev.get(id) : (Object.prototype.hasOwnProperty.call(prev, id) ? prev[id] : null);
    world.providers.buildingHints = (id, b, tk) => {
      let base = null; try { base = look(id, b, tk); } catch (_) { base = null; }
      const m = H.get(id); if (!m) return base;
      if (base && (base.ty != null || base.typology != null)) return base;
      S.hits++; return Object.assign({}, base || {}, { ty: m.ty, rs: base && base.rs ? base.rs : m.rs, basis: 'shape', src: (base && base.src) || 'שכונת וילות' });
    };
    S.hooked = true;
    try { if (api && typeof api.emit === 'function') api.emit('buildingHints', { src: 'area-typology' }); } catch (_) {}
    return true;
  }
  const WARM = [1.85, 2.1, 1.8], ON_WARM = qs.get('roofwarm') !== '0';
  function warmRoof() {   // חומר יכול להתחלף (override) – בודקים כל כמה שניות, משנים פעם אחת לכל חומר
    const Y = WIN.YZMAT; const m = Y && typeof Y.get === 'function' ? Y.get('buildings.roofTile') : null;
    if (!m || !m.color || (m.userData && (m.userData.yzWarm || m.userData.tileNorm))) return; m.userData = m.userData || {};   // tileNorm: תוסף הבניינים כבר כייל את הגוון (27.12, ?fronts=0 מבטל)
    m.userData.yzWarm = m.color.clone(); m.color.setRGB(m.color.r * WARM[0], m.color.g * WARM[1], m.color.b * WARM[2]); S.warm = (S.warm || 0) + 1;
  }
  let lastT = -1e9;
  YZW.register({
    id: 'area-typology', name: 'טיפוס וגג לפי השכונה (וילות/רעפים)', dept: 'integration', order: 46,
    init(world, api) {
      const O = WIN.YZ_DATA_OVERLAYS;
      const go = () => { try { hook(world, api); } catch (e) { S.err = String(e && e.message || e); } };
      if (!ON_TY) return;
      if (O && O.ready && typeof O.ready.then === 'function') O.ready.then(go, go); else go();
    },
    update() { const now = performance.now(); if (ON_WARM && now - lastT > 1500) { lastT = now; try { warmRoof(); } catch (e) { S.err = String(e && e.message || e); } } },
    dispose() { /* הרמז נשאר עד טעינה מחדש; ?areaty=0 מכבה */
      try { const m = WIN.YZMAT && WIN.YZMAT.get('buildings.roofTile'); if (m && m.userData && m.userData.yzWarm) { m.color.copy(m.userData.yzWarm); delete m.userData.yzWarm; } } catch (_) {} }
  });
})();
