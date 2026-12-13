// תרני זרקורים גבוהים ועמודי כדורעף על רצועת החול ליד הנמל (סרטון 12.12 16:29, פנורמה)
// מקור: twin/data/photos/scan-1212/phone_VID_20261212_162937_f01–f06 (תרנים עם ראש זרקור, רצועת חול 80–120 מ'). כל המידות, המיקומים והגוונים משוער (מצילומים, לא מדידה); מיקום ±10–20 מ' לפי GPS של הטלפון.
// ≤ 4 רשתות (InstancedMesh), בלי טקסטורות ובלי אורות – תקציב lab בטלפון.
(function () {
  'use strict';
  const E = 165967.8, N = 635797.8;   // ITM אמיתי (EPSG:2039) של עוגן הקבוצה
  const PARTS = [["floodlights-and-posts", "box", 0.6, [[5, 8.0, -60, 0.35, 16.0, 0.35, 10133668, 0], [5, 16.3, -60, 2.4, 0.9, 0.5, 15263970, 90], [5, 15.6, -60, 0.25, 0.9, 0.25, 9080980, 0], [8, 8.0, -10, 0.35, 16.0, 0.35, 10133668, 0], [8, 16.3, -10, 2.4, 0.9, 0.5, 15263970, 90], [8, 15.6, -10, 0.25, 0.9, 0.25, 9080980, 0], [4, 8.0, 40, 0.35, 16.0, 0.35, 10133668, 0], [4, 16.3, 40, 2.4, 0.9, 0.5, 15263970, 90], [4, 15.6, 40, 0.25, 0.9, 0.25, 9080980, 0], [-30, 8.0, 15, 0.35, 16.0, 0.35, 10133668, 0], [-30, 16.3, 15, 2.4, 0.9, 0.5, 15263970, 90], [-30, 15.6, 15, 0.25, 0.9, 0.25, 9080980, 0], [-20, 1.25, -40, 0.12, 2.5, 0.12, 14211803, 0], [-20, 1.25, -30, 0.12, 2.5, 0.12, 14211803, 0], [25, 1.25, 60, 0.12, 2.5, 0.12, 14211803, 0], [25, 1.25, 70, 0.12, 2.5, 0.12, 14211803, 0], [-20, 2.25, -35, 0.03, 0.9, 9.6, 15921904, 0], [25, 2.25, 65, 0.03, 0.9, 9.6, 15921904, 0]]]];   // [שם, גאומטריה, [x,y,z,sx,sy,sz,צבע,סיבוב°]...] – x מזרח, z דרום (מסגרת הסצנה), y מעל הקרקע בעוגן
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function'); }
  function free(root) {
    if (!root) return;
    try { if (!root.userData) root.userData = {}; root.userData.__disposed = true; } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const seen = new Set();
    try { root.traverse(o => { if (!o) return; if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); for (const m of ms) if (m && !seen.has(m)) { seen.add(m); try { m.dispose(); } catch (_) {} }
      try { if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose(); } catch (_) {} }); } catch (_) {}
  }
  function geo(T, kind) {
    if (kind === 'rock' && typeof T.SphereGeometry === 'function') return new T.SphereGeometry(0.5, 6, 4);   // סלע: כדור דל-פאות, מתוח
    if (kind === 'pole' && typeof T.CylinderGeometry === 'function') return new T.CylinderGeometry(0.5, 0.5, 1, 8);
    return new T.BoxGeometry(1, 1, 1);
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try {
    YZW.register({ id: 'lab-beach-floodlights', order: 112,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn(), hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        const T = THREE; g = new T.Group(); g.name = 'lab-beach-floodlights'; g.userData = { prov: 'משוער – תרני זרקורים וכדורעף בחוף' };
        const created = [];
        try {
          const m = new T.Matrix4(), ms = new T.Matrix4(), c = new T.Color();
          for (const [name, kind, rough, list] of PARTS) {
            const mesh = new T.InstancedMesh(geo(T, kind), new T.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: kind === 'pole' ? 0.4 : 0.0 }), list.length);
            created.push(mesh); mesh.name = name;
            list.forEach((b, i) => { m.makeRotationY((b[7] || 0) * Math.PI / 180); m.multiply(ms.makeScale(b[3], b[4], b[5])); m.setPosition(b[0], b[1], b[2]); mesh.setMatrixAt(i, m); if (mesh.setColorAt) mesh.setColorAt(i, c.setHex(b[6])); });
            if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            mesh.castShadow = kind !== 'flat'; mesh.receiveShadow = true;
            // חיתוך לפי שדה ראייה: כדור תוחם של כל המופעים (three ≥ r151); בלי זה – תמיד מצויר (נמדד: +10 קריאות ציור בהארז, רחוק מהחוף)
            if (typeof mesh.computeBoundingSphere === 'function') { mesh.computeBoundingSphere(); mesh.frustumCulled = true; } else mesh.frustumCulled = false;
            g.add(mesh);
          }
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
        } catch (_) { free(g); g = null; for (const x of created) { try { x.dispose(); } catch (_2) {} } }
      },
      update() {},
      dispose() { free(g); g = null; } });
  } catch (_) {}
})();
