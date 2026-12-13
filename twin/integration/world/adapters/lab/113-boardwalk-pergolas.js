// סוכות צל מעץ עם גג מחורר ושביל נגיש אפור עם קווים לבנים מהטיילת לחול (סרטון 12.12 16:34)
// מקור: twin/data/photos/scan-1212/phone_VID_20261212_163426_f02/f03, 163440_f03/f04 (גג מחורר, שביל כחול-אפור, סמל נגישות). כל המידות, המיקומים והגוונים משוער (מצילומים, לא מדידה); מיקום ±10–20 מ' לפי GPS של הטלפון.
// ≤ 4 רשתות (InstancedMesh), בלי טקסטורות ובלי אורות – תקציב lab בטלפון.
(function () {
  'use strict';
  const E = 165925.5, N = 635566.6;   // ITM אמיתי (EPSG:2039) של עוגן הקבוצה
  const PARTS = [["pergola-wood", "box", 0.85, [[-32.6, 1.6, -11.6, 0.18, 3.2, 0.18, 14274493, 0], [-32.6, 1.6, -6.4, 0.18, 3.2, 0.18, 14274493, 0], [-27.4, 1.6, -11.6, 0.18, 3.2, 0.18, 14274493, 0], [-27.4, 1.6, -6.4, 0.18, 3.2, 0.18, 14274493, 0], [-30, 3.2, -11.6, 5.6, 0.16, 0.16, 13616304, 0], [-30, 3.2, -6.4, 5.6, 0.16, 0.16, 13616304, 0], [-32.6, 1.6, -2.6, 0.18, 3.2, 0.18, 14274493, 0], [-32.6, 1.6, 2.6, 0.18, 3.2, 0.18, 14274493, 0], [-27.4, 1.6, -2.6, 0.18, 3.2, 0.18, 14274493, 0], [-27.4, 1.6, 2.6, 0.18, 3.2, 0.18, 14274493, 0], [-30, 3.2, -2.6, 5.6, 0.16, 0.16, 13616304, 0], [-30, 3.2, 2.6, 5.6, 0.16, 0.16, 13616304, 0], [-32.6, 1.6, 6.4, 0.18, 3.2, 0.18, 14274493, 0], [-32.6, 1.6, 11.6, 0.18, 3.2, 0.18, 14274493, 0], [-27.4, 1.6, 6.4, 0.18, 3.2, 0.18, 14274493, 0], [-27.4, 1.6, 11.6, 0.18, 3.2, 0.18, 14274493, 0], [-30, 3.2, 6.4, 5.6, 0.16, 0.16, 13616304, 0], [-30, 3.2, 11.6, 5.6, 0.16, 0.16, 13616304, 0], [-44.6, 1.6, -7.1, 0.18, 3.2, 0.18, 14274493, 0], [-44.6, 1.6, -1.9, 0.18, 3.2, 0.18, 14274493, 0], [-39.4, 1.6, -7.1, 0.18, 3.2, 0.18, 14274493, 0], [-39.4, 1.6, -1.9, 0.18, 3.2, 0.18, 14274493, 0], [-42, 3.2, -7.1, 5.6, 0.16, 0.16, 13616304, 0], [-42, 3.2, -1.9, 5.6, 0.16, 0.16, 13616304, 0], [-44.6, 1.6, 1.9, 0.18, 3.2, 0.18, 14274493, 0], [-44.6, 1.6, 7.1, 0.18, 3.2, 0.18, 14274493, 0], [-39.4, 1.6, 1.9, 0.18, 3.2, 0.18, 14274493, 0], [-39.4, 1.6, 7.1, 0.18, 3.2, 0.18, 14274493, 0], [-42, 3.2, 1.9, 5.6, 0.16, 0.16, 13616304, 0], [-42, 3.2, 7.1, 5.6, 0.16, 0.16, 13616304, 0]]], ["pergola-roof", "box", 0.8, [[-30, 3.34, -11.8, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -11.1, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -10.4, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -9.7, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -9.0, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -8.3, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -7.6, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -6.9, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -6.2, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -2.8, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -2.1, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -1.4, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, -0.7, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 0.0, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 0.7, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 1.4, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 2.1, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 2.8, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 6.2, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 6.9, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 7.6, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 8.3, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 9.0, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 9.7, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 10.4, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 11.1, 6.0, 0.05, 0.42, 15327696, 0], [-30, 3.34, 11.8, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -7.3, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -6.6, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -5.9, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -5.2, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -4.5, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -3.8, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -3.1, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -2.4, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, -1.7, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 1.7, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 2.4, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 3.1, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 3.8, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 4.5, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 5.2, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 5.9, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 6.6, 6.0, 0.05, 0.42, 15327696, 0], [-42, 3.34, 7.3, 6.0, 0.05, 0.42, 15327696, 0]]], ["access-path", "flat", 0.9, [[-30, 0.03, 18, 60, 0.05, 2.4, 8225672, 0], [-30, 0.06, 16.8, 60, 0.02, 0.12, 16053490, 0], [-30, 0.06, 19.2, 60, 0.02, 0.12, 16053490, 0], [-6, 0.07, 18, 1.6, 0.02, 1.6, 3108789, 0]]]];   // [שם, גאומטריה, [x,y,z,sx,sy,sz,צבע,סיבוב°]...] – x מזרח, z דרום (מסגרת הסצנה), y מעל הקרקע בעוגן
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
    YZW.register({ id: 'lab-boardwalk-pergolas', order: 113,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn(), hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        const T = THREE; g = new T.Group(); g.name = 'lab-boardwalk-pergolas'; g.userData = { prov: 'משוער – סוכות צל ושביל נגיש בחוף' };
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
