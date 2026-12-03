// תעלת כבלים אנכית וקופסת חיבור על חזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-cable-conduit), אושר כמו שהוא. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-cable-conduit', order: 140,
    init(world) {
      const T = THREE, X = -6.0; /* משוער */
      const mat = new T.MeshStandardMaterial({ color: 0x9c9c98, roughness: 0.7 });
      const conduit = new T.Mesh(new T.BoxGeometry(0.04, 2.4, 0.06), mat); /* משוער */
      const box = new T.Mesh(new T.BoxGeometry(0.06, 0.12, 0.12), mat); /* משוער */
      conduit.position.set(X + 0.02, 1.2, 8.2);
      box.position.set(X + 0.03, 2.46, 8.2);
      g = new T.Group(); g.name = 'lab-haerez-cable-conduit'; g.add(conduit, box);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
