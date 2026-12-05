// חריץ של אריח חסר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-broken-tile-gap), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-broken-tile-gap',
    order: 248,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.003, 0.1, 0.1) /* משוער */, new T.MeshStandardMaterial({ color: 0x5f5a52, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.0015, 0.5, 1.1); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-broken-tile-gap';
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
