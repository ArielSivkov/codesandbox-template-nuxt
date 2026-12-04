// עציץ חרס גדול עם צמח על המדרכה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-terracotta-pot), תוקן ע"י קלוד (אותיות ערביות בשורת הכותרת). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-terracotta-pot',
    order: 166,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pot = new T.Mesh(new T.CylinderGeometry(0.2, 0.15, 0.4, 12), new T.MeshStandardMaterial({ color: 0xa0522d, roughness: 0.9, metalness: 0 }));
      pot.position.set(X + 0.35, 0.2, 13.75); /* משוער */
      const plant = new T.Mesh(new T.SphereGeometry(0.3, 12, 12), new T.MeshStandardMaterial({ color: 0x4a6b35, roughness: 0.9, metalness: 0 }));
      plant.position.set(X + 0.35, 0.68, 13.75); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-terracotta-pot';
      g.add(pot, plant);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
      else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    }
  });
}());
