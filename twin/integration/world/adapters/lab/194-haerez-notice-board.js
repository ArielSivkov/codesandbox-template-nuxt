// לוח מודעות של ועד הבית ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-notice-board), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-notice-board',
    order: 194,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.02, 0.6, 0.8) /* משוער */, new T.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.9, metalness: 0 }));
      m0.position.set(X + 0.01, 1.5, 4.4); /* משוער */
      const m1 = new T.Mesh(new T.BoxGeometry(0.03, 0.04, 0.84) /* משוער */, new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.5, metalness: 0.6 }));
      m1.position.set(X + 0.015, 1.82, 4.4); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-notice-board';
      g.add(m0, m1);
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
