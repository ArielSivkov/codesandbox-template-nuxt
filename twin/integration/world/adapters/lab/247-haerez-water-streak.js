// פס כתם מים אנכי ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-water-streak), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-water-streak',
    order: 247,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.5, 0.06) /* משוער */, new T.MeshStandardMaterial({ color: 0x8c8676, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.001, 2.9, 0.6); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-water-streak';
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
