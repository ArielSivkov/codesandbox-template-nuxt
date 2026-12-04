// שלושה שיחים נמוכים ליד הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-shrub-cluster), תוקן ע"י קלוד: שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-shrub-cluster',
    order: 170,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const shrubs = new T.InstancedMesh(new T.SphereGeometry(0.25, 12, 10), new T.MeshStandardMaterial({ color: 0x3e6b2f, roughness: 0.9, metalness: 0 }), 3);
      const m_shrubs = new T.Matrix4();
      shrubs.setMatrixAt(0, m_shrubs.makeTranslation(X + 0.35 /* משוער */, 0.25 /* משוער */, 11.0 /* משוער */));
      shrubs.setMatrixAt(1, m_shrubs.makeTranslation(X + 0.35 /* משוער */, 0.25 /* משוער */, 11.5 /* משוער */));
      shrubs.setMatrixAt(2, m_shrubs.makeTranslation(X + 0.35 /* משוער */, 0.25 /* משוער */, 12.0 /* משוער */));

      g = new T.Group();
      g.name = 'lab-haerez-shrub-cluster';
      g.add(shrubs);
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
