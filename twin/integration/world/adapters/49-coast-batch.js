// איחוד רשתות חוף הנמל (lab 110–114) לקריאות ציור מעטות — 0.7.6
// הצוות האדום (13.12): חמשת אדפטרי החוף מוסיפים 10 רשתות במקום שמציגים; בהליכה ב-166020,635970 יש 132 קריאות ציור (תקרה 120).
// כאן: אחרי שהקבוצות הוצבו (YZW_placeITM, כולל תיקון הגובה כשהאריח נטען) — מאחדים לפי (גאומטריה, צל, ברק, מתכת)
// ל-InstancedMesh אחד לכל מפתח (10 → 4), מסתירים את המקור, ובונים מחדש אם קבוצה זזה/נבנתה מחדש. dispose מחזיר הכול.
// לא נוגע בקבצי ה-lab עצמם. ?coastbatch=0 מכבה.
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try { if (new URLSearchParams(location.search).get('coastbatch') === '0') return; } catch (_) {}
  const NAMES = ['lab-port-kurkar-shelf', 'lab-port-south-wall', 'lab-beach-floodlights', 'lab-boardwalk-pergolas', 'lab-boardwalk-buildings'];
  const S = { world: null, sig: '', merged: [], hidden: [], tick: 0, stats: { builds: 0, src: 0, out: 0 } };

  function unmerge() {
    for (const m of S.merged) {
      try { if (m.parent) m.parent.remove(m); } catch (_) {}
      try { m.geometry.dispose(); } catch (_) {}
      try { m.material.dispose(); } catch (_) {}
      try { m.dispose && m.dispose(); } catch (_) {}
    }
    for (const m of S.hidden) { try { m.visible = true; } catch (_) {} }
    S.merged = []; S.hidden = []; S.sig = '';
  }

  function findGroups(scene) {
    const out = [];
    for (const n of NAMES) {
      const g = scene.getObjectByName(n);
      if (!g || !g.parent || (g.userData && g.userData.__disposed)) return null;
      out.push(g);
    }
    return out;
  }

  function signature(groups) {
    return groups.map(g => {
      let k = 0; g.children.forEach(c => { if (c.isInstancedMesh && !c.userData.__coastBatch) k++; });
      return [g.id, Math.round(g.position.x * 100), Math.round(g.position.y * 100), Math.round(g.position.z * 100), k].join(':');
    }).join('|');
  }

  function build(T, groups) {
    unmerge();
    const anchor = groups[0];
    groups.forEach(g => g.updateMatrixWorld(true));
    const inv = new T.Matrix4().copy(anchor.matrixWorld).invert();
    const buckets = new Map();
    const M = new T.Matrix4(), I = new T.Matrix4(), C = new T.Color();
    let src = 0;
    for (const g of groups) {
      for (const m of g.children) {
        if (!m.isInstancedMesh || m.userData.__coastBatch || !m.geometry || !m.material || Array.isArray(m.material)) continue;
        const mat = m.material, geo = m.geometry;
        const rough = Number(mat.roughness) || 0, metal = Number(mat.metalness) || 0;
        // ברק ממוצע בתוך הדלי (0.6–0.95 → ~0.85): הבדל חזותי זניח מול 6 קריאות ציור (צוות אדום 13.12, נמוך)
        const key = [geo.type, JSON.stringify(geo.parameters || {}), m.castShadow ? 1 : 0, rough < 0.3 ? 's' : 'r', metal > 0.2 ? 'm' : 'd'].join('|');
        let b = buckets.get(key);
        if (!b) { b = { geo, cast: m.castShadow, rough: [], metal, items: [] }; buckets.set(key, b); }
        const base = new T.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, I);
          M.multiplyMatrices(base, I);
          if (m.instanceColor) m.getColorAt(i, C); else C.copy(mat.color || C.setHex(0xffffff));
          b.items.push({ m: M.clone(), c: C.getHex() });
          b.rough.push(rough);
        }
        S.hidden.push(m); src++;
      }
    }
    for (const [key, b] of buckets) {
      if (!b.items.length) continue;
      const rough = b.rough.reduce((a, v) => a + v, 0) / b.rough.length;
      const mesh = new T.InstancedMesh(b.geo.clone(), new T.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: b.metal }), b.items.length);
      b.items.forEach((it, i) => { mesh.setMatrixAt(i, it.m); if (mesh.setColorAt) mesh.setColorAt(i, C.setHex(it.c)); });
      if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = !!b.cast; mesh.receiveShadow = true;
      mesh.name = 'coast-batch:' + key.split('|')[0] + (b.cast ? '' : ':flat');
      mesh.userData.__coastBatch = true;
      if (typeof mesh.computeBoundingSphere === 'function') { mesh.computeBoundingSphere(); mesh.frustumCulled = true; } else mesh.frustumCulled = false;
      anchor.add(mesh); S.merged.push(mesh);
    }
    for (const m of S.hidden) m.visible = false;
    S.sig = signature(groups);
    S.stats.builds++; S.stats.src = src; S.stats.out = S.merged.length;
  }

  YZW.register({
    id: 'coast-batch', name: 'איחוד רשתות חוף הנמל', order: 116,
    init(world) { S.world = world; S.tick = 0; },
    update(dt, world) {
      if (++S.tick % 20) return;
      const T = (world && world.THREE) || (typeof THREE !== 'undefined' ? THREE : null);
      if (!T || !world || !world.scene) return;
      // מקור שנבנה מחדש/נמחק: הרשתות המאוחדות היו ילדים של העוגן הישן — משחררים ומאחדים מחדש
      if (S.merged.length && S.merged.some(m => !m.parent || !m.parent.parent)) unmerge();
      const groups = findGroups(world.scene);
      if (!groups) { if (S.merged.length) unmerge(); return; }
      const sig = signature(groups);
      if (sig === S.sig) return;
      try { build(T, groups); } catch (e) { S.err = String(e && e.message || e); unmerge(); }
    },
    dispose() { unmerge(); S.world = null; }
  });
  try { window.YZCoastBatch = { S, unmerge }; } catch (_) {}
})();
