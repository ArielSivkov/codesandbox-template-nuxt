// כתם פיח מעל פתח אוורור ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-soot-stain), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-soot-stain',
    order: 235,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.2, 0.25) /* משוער */, new T.MeshStandardMaterial({ color: 0x55524c, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.001, 3.6, -2.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-soot-stain';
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
