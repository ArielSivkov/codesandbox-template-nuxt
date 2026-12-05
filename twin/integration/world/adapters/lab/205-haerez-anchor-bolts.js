// ברגי עיגון ישנים בקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-anchor-bolts), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-anchor-bolts',
    order: 205,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.02, 0.02, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x6b6b6b, roughness: 0.5, metalness: 0.6 }));
      m0.position.set(X + 0.01, 2.0, -1.6); /* משוער – צמוד לקיר */
      const m1 = new T.Mesh(new T.BoxGeometry(0.02, 0.02, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x6b6b6b, roughness: 0.5, metalness: 0.6 }));
      m1.position.set(X + 0.01, 2.0, -1.3); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-anchor-bolts';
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
