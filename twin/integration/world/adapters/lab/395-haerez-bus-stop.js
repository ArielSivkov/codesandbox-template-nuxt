// סככת תחנת אוטובוס פשוטה ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), תוקנה ע"י קלוד (מיקום – המודל שם אותה כ-3 ק"מ מהארז; dispose; עטיפת IIFE).
// כל המידות והמיקום משוער (לא נמדד); קיום תחנה במקום הזה לא אומת מצילום.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-bus-stop',
    order: 395,
    init(world) {
      const T = THREE, X = -9.0, Z = 4.0; // היסט על המדרכה – משוער
      const metal = new T.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.5, metalness: 0.6 });
      const glass = new T.MeshStandardMaterial({ color: 0xbfd8e6, transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false });
      const post = new T.BoxGeometry(0.1, 2.4, 0.1);   // משוער
      const roofG = new T.BoxGeometry(3.0, 0.05, 1.4); // משוער
      const glassG = new T.BoxGeometry(3.0, 1.8, 0.02); // משוער
      const benchG = new T.BoxGeometry(1.8, 0.05, 0.4); // משוער
      const inner = new T.Group();
      const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(X + x, y, Z + z); inner.add(m); };
      add(post, metal, -1.45, 1.2, -0.65);
      add(post, metal, 1.45, 1.2, -0.65);
      add(roofG, metal, 0, 2.425, 0);
      add(glassG, glass, 0, 1.1, -0.68);
      add(benchG, metal, 0, 0.45, -0.4);
      g = new T.Group(); g.name = 'lab-haerez-bus-stop'; g.add(inner);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const seen = new Set();
      g.traverse(c => { if (c.isMesh) { if (!seen.has(c.geometry)) { seen.add(c.geometry); c.geometry.dispose(); } if (!seen.has(c.material)) { seen.add(c.material); c.material.dispose(); } } });
      g = null;
    }
  });
})();
