/* 47-beach-sand — רצועת החוף בצבע חול (0.7.3, צילומי 12.12 ליד הנמל: רצועת חול 80–120 מ' בלי מבנים).
 * world.js צובע "חוף" רק מתחת ל-3.5 מ' גובה; ליד הנמל מודל הגבהים הגס שם את החוף גבוה יותר → הקרקע נצבעה עירוני/דשא (זית).
 * כאן: אחרי שאריח נטען, כל קודקוד יבשה עד SAND_M מ' מתא ים (W.H < −0.5) נצבע חול, ובין SAND_M ל-FADE_M מעבר רך.
 * לא נוגע בגבהים, בבניינים או בכבישים; רק במאפיין הצבע של רשת הקרקע. כיבוי: ?beachsand=0. משוער (רוחב החוף לפי צילומים, לא מדידה).
 */
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try { if (new URLSearchParams(location.search).get('beachsand') === '0') return; } catch (_) {}
  const SAND = [0.90, 0.83, 0.66], SAND_M = 110, FADE_M = 140, MAX_H = 18, STEP = 25, NT = 41, R = Math.ceil(FADE_M / STEP);
  const S = { done: new WeakSet(), n: 0, tiles: 0 };
  function seaDist(W, x, z) {   // מרחק (מ') לתא ים הקרוב ברשת של 25 מ' (תאים שהאריח שלהם עוד לא נטען לא נחשבים)
    let best = 1e9;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const d = Math.hypot(i, j) * STEP; if (d >= best || d > FADE_M) continue;
      const h = W.H(x + i * STEP, z + j * STEP); if (Number.isFinite(h) && h < -0.5) best = d;
    }
    return best;
  }
  function paint(W, t) {
    if (!t || !t.terrain || !t.terrain.geometry || !t.hgt || S.done.has(t.terrain)) return;
    const g = t.terrain.geometry, pos = g.getAttribute('position'), col = g.getAttribute('color');
    if (!pos || !col || pos.count !== NT * NT) return;
    let any = false;
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i); if (!(h >= 0) || h > MAX_H) continue;
      const d = seaDist(W, pos.getX(i), pos.getZ(i)); if (d > FADE_M) continue;
      const a = d <= SAND_M ? 1 : 1 - (d - SAND_M) / (FADE_M - SAND_M);
      col.setXYZ(i, col.getX(i) + (SAND[0] - col.getX(i)) * a, col.getY(i) + (SAND[1] - col.getY(i)) * a, col.getZ(i) + (SAND[2] - col.getZ(i)) * a); any = true; S.n++;
    }
    if (any) { col.needsUpdate = true; S.tiles++; }
    S.done.add(t.terrain);
  }
  YZW.register({ id: 'beach-sand', name: 'רצועת חוף בצבע חול (צילומי 12.12)', dept: 'integration', order: 47,
    init(world, api) {
      const W = world && world.data && world.data.W; if (!W || typeof W.H !== 'function' || !api || typeof api.eachTile !== 'function') return;
      // אריח שנטען אחרי שכנו: גם השכן נצבע מחדש פעם אחת (ים באריח החדש) – לכן "done" לפי רשת הקרקע ולא לפי מפתח
      api.eachTile((t, kind) => { if (kind !== 'add') return; try { paint(W, t); } catch (_) {} });
      try { window.YZ_BEACH_SAND = S; } catch (_) {}
    },
    update() {},
    dispose() {} });
})();
