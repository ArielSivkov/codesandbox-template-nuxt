// תפסי כבל קטנים בקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-cable-clips), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-cable-clips',
    order: 207,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.01, 0.01, 0.01) /* משוער */, new T.MeshStandardMaterial({ color: 0x8f8f8f, roughness: 0.7, metalness: 0 }));
      m0.position.set(X + 0.005, 2.8, 0.6); /* משוער – צמוד לקיר */
      const m1 = new T.Mesh(new T.BoxGeometry(0.01, 0.01, 0.01) /* משוער */, new T.MeshStandardMaterial({ color: 0x8f8f8f, roughness: 0.7, metalness: 0 }));
      m1.position.set(X + 0.005, 2.8, 0.9); /* משוער – צמוד לקיר */
      const m2 = new T.Mesh(new T.BoxGeometry(0.01, 0.01, 0.01) /* משוער */, new T.MeshStandardMaterial({ color: 0x8f8f8f, roughness: 0.7, metalness: 0 }));
      m2.position.set(X + 0.005, 2.8, 1.2); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-cable-clips';
      g.add(m0, m1, m2);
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
