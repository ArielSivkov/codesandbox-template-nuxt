// דיבלים לבנים בקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-wall-plugs), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-wall-plugs',
    order: 209,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.01, 0.01, 0.01) /* משוער */, new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.6, metalness: 0 }));
      m0.position.set(X + 0.005, 1.9, -2.4); /* משוער – צמוד לקיר */
      const m1 = new T.Mesh(new T.BoxGeometry(0.01, 0.01, 0.01) /* משוער */, new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.6, metalness: 0 }));
      m1.position.set(X + 0.005, 1.9, -2.1); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-wall-plugs';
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
