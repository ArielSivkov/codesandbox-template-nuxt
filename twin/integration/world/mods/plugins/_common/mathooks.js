/* plugins/_common/mathooks.js — וו חומרים וגאומטריות משותף לתוספים (מחלקת התוספים, ESH27).
 *
 * מטרה: מחלקת השיידרים ("look-pro", swarm/shaders) תוכל להחליף כל חומר/גאומטריה של התוספים בלי לגעת בקוד שלהם.
 * כל תוסף "מספק" (provide) חומר ברירת מחדל לחריץ (slot); מי שרוצה להחליף קורא override(slot, mat) ומקבל פונקציית ביטול.
 * הצרכנים (התוספים) מאזינים ב-on(slot, fn) ומחליפים את החומר בכל המשים שלהם (בלי בנייה מחדש של גאומטריה).
 *
 *   YZMAT.provide(slot, material, meta)   — ברירת מחדל (meta: { owner, attrs:['afl','afc',…], note })
 *   YZMAT.override(slot, matOrFactory)    — factory(defaultMat, meta) → material ; מחזיר restore()
 *   YZMAT.get(slot)                       — החומר הפעיל (override אם יש, אחרת ברירת המחדל)
 *   YZMAT.on(slot, fn)                    — fn(newMat, oldMat) בכל החלפה ; מחזיר ביטול הרשמה
 *   YZMAT.slots()                         — רשימת החריצים + מי מספק + האם הוחלף
 *   YZMAT.geometry.provide/override/get/on — אותו דבר לגאומטריות (למשל procgen.bench ← מודל CC0 של מחלקת הנכסים)
 *
 * בטוח לטעינה כפולה (כל תוסף טוען אותו ב-scripts). אין תלות ב-three.js.
 */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  try { if (G && G.YZMAT) return; } catch (_) { return; }
  function registry(kind) {
    const S = new Map();   // slot → { def, meta, ovr, subs:Set }
    const rec = slot => { let r = S.get(slot); if (!r) S.set(slot, r = { def: null, meta: {}, ovr: null, subs: new Set() }); return r; };
    const prune = (slot, r) => { if (r && !r.def && !r.ovr && !r.subs.size) S.delete(slot); };
    const cur = r => r.ovr || r.def;
    const fire = (r, nw, old) => { if (nw === old) return; for (const fn of [...r.subs]) { try { fn(nw, old); } catch (e) { console.warn('[yzmat]', kind, e); } } };
    const okSlot = s => typeof s === 'string' && s.length > 0;
    const normMeta = m => { if (!m || typeof m !== 'object' || Array.isArray(m)) return {}; try { return Object.assign({}, m); } catch (_) { return {}; } };
    return {
      provide(slot, obj, meta) {
        if (!okSlot(slot)) return obj;
        const normObj = obj == null ? null : obj;
        if (normObj == null && !S.has(slot)) return obj;
        const r = rec(slot), old = cur(r);
        r.def = normObj; r.meta = normObj == null ? {} : normMeta(meta);
        if (!r.ovr) fire(r, normObj, old);
        prune(slot, r);
        return obj;
      },
      override(slot, v) {
        if (!okSlot(slot)) return () => {};
        const existed = S.has(slot);
        const curRec = existed ? S.get(slot) : null;
        let o = v;
        if (typeof v === 'function') {
          try { o = v(curRec ? curRec.def : null, curRec ? curRec.meta : {}); } catch (e) { console.warn('[yzmat]', kind, 'override factory error', e); return () => {}; }
        }
        const norm = o == null ? null : o;
        if (norm == null && !existed) return () => {};
        const r = rec(slot), old = cur(r);
        r.ovr = norm; fire(r, cur(r), old);
        prune(slot, r);
        return () => { if (norm == null || r.ovr !== norm) return; const was = cur(r); r.ovr = null; fire(r, cur(r), was); prune(slot, r); };
      },
      get(slot) { if (!okSlot(slot)) return null; const r = S.get(slot); return r ? cur(r) : null; },
      meta(slot) { if (!okSlot(slot)) return null; const r = S.get(slot); return r ? Object.assign({}, r.meta) : null; },
      on(slot, fn) { if (!okSlot(slot) || typeof fn !== 'function') return () => {}; const r = rec(slot); r.subs.add(fn); return () => { r.subs.delete(fn); if (!r.def && !r.ovr && !r.subs.size) S.delete(slot); }; },
      withdraw(slot) { if (!okSlot(slot)) return; const r = S.get(slot); if (!r) return; const old = cur(r); r.def = null; r.meta = {}; if (!r.ovr) fire(r, cur(r), old); if (!r.ovr && !r.subs.size) S.delete(slot); },
      slots() { return [...S.entries()].map(([k, r]) => ({ slot: k, owner: r.meta.owner || '', overridden: !!r.ovr, has: !!cur(r), note: r.meta.note || '' })); },
    };
  }
  const M = registry('material');
  M.geometry = Object.freeze(registry('geometry'));
  M.version = '1.0';
  try { G.YZMAT = Object.freeze(M); } catch (_) {}
})();
