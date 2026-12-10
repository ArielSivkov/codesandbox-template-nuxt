// מעקה הולכי רגל ליד מעבר החציה · הארז · 6 עמודים כל 2 מ', מאחזים ב-1.0 וב-0.3 מ', לבן עם שרוולים אדומים. כל המידות והמיקום משוער.
// טיוטת qwen2.5-coder (t:lab-haerez-pedestrian-guardrail-20261210c), תוקן ע"י קלוד (הוסרו "גלגלים", מזהה וסדר).
(function () {
  'use strict';
  const E = 168126, N = 636586; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-pedestrian-guardrail', order: 422,
    init(world) {
      const T = THREE;
      const white = new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6, metalness: 0.4 });
      const red = new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.6, metalness: 0.3 });
      const postGeo = new T.CylinderGeometry(0.03, 0.03, 1.0, 10);
      const barGeo = new T.BoxGeometry(10.0, 0.05, 0.05);
      const sleeveGeo = new T.BoxGeometry(0.3, 0.068, 0.068);
      g = new T.Group(); g.name = 'lab-haerez-pedestrian-guardrail';
      for (let x = -5; x <= 5; x += 2) { const p = new T.Mesh(postGeo, white); p.position.set(x, 0.5, 0); g.add(p); }
      [1.0, 0.3].forEach(y => { const b = new T.Mesh(barGeo, white); b.position.y = y; g.add(b); });
      for (let x = -4; x <= 4; x += 2) { const s = new T.Mesh(sleeveGeo, red); s.position.set(x, 1.0, 0); g.add(s); }
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const geos = new Set(), mats = new Set();
      g.traverse(c => { if (c.isMesh) { geos.add(c.geometry); mats.add(c.material); } });
      geos.forEach(o => o.dispose()); mats.forEach(m => m.dispose());
      g = null;
    } });
})();
