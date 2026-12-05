// טבעת חלודה סביב חור בורג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-rust-ring), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-rust-ring',
    order: 232,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.04, 0.04) /* משוער */, new T.MeshStandardMaterial({ color: 0x8a5530, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.001, 2.1, -5.2); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-rust-ring';
      g.add(m0);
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
