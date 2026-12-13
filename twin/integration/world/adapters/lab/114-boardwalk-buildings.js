// מבנה שירותים לבן, מבנה כתום-אדום בקו הטיילת ומגדל מציל ממתכת (סרטון 12.12 16:34)
// מקור: twin/data/photos/scan-1212/phone_VID_20261212_163426_f02 (מבנה לבן), 163440_f03/f04 (מבנה כתום-אדום, תאומים מאחור), ניתוח ANALYSIS-phone.json. כל המידות, המיקומים והגוונים משוער (מצילומים, לא מדידה); מיקום ±10–20 מ' לפי GPS של הטלפון.
// ≤ 4 רשתות (InstancedMesh), בלי טקסטורות ובלי אורות – תקציב lab בטלפון.
(function () {
  'use strict';
  const E = 165925.5, N = 635566.6;   // ITM אמיתי (EPSG:2039) של עוגן הקבוצה
  const PARTS = [["boardwalk-buildings", "box", 0.8, [[-6, 1.8, -26, 10, 3.6, 6, 15855850, 0], [-6, 3.75, -26, 10.6, 0.3, 6.6, 14209732, 0], [-1, 1.1, -22.9, 1.2, 2.2, 0.05, 4876940, 0], [8, 3.5, -72, 22, 7.0, 12, 13784367, 0], [8, 7.2, -72, 22.8, 0.4, 12.8, 12076330, 0], [-3.3, 1.6, -72, 0.06, 2.4, 9, 3029568, 0], [-92, 1.5, -10, 0.2, 3.0, 0.2, 10462890, 0], [-89, 1.5, -10, 0.2, 3.0, 0.2, 10462890, 0], [-92, 1.5, -7, 0.2, 3.0, 0.2, 10462890, 0], [-89, 1.5, -7, 0.2, 3.0, 0.2, 10462890, 0], [-90.5, 4.1, -8.5, 3.4, 2.2, 3.4, 12173766, 0], [-90.5, 5.35, -8.5, 4.0, 0.25, 4.0, 7305856, 0]]]];   // [שם, גאומטריה, [x,y,z,sx,sy,sz,צבע,סיבוב°]...] – x מזרח, z דרום (מסגרת הסצנה), y מעל הקרקע בעוגן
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
    YZW.register({ id: 'lab-boardwalk-buildings', order: 114,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn(), hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        const T = THREE; g = new T.Group(); g.name = 'lab-boardwalk-buildings'; g.userData = { prov: 'משוער – מבני טיילת ומגדל מציל' };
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
