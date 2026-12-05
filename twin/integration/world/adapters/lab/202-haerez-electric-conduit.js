// צינור חשמל אפור אנכי ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-electric-conduit), נבדק ע"י קלוד (תיקון: metalness 0.6→0 (פלסטיק)). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-electric-conduit',
    order: 202,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.03, 2.0, 0.03) /* משוער */, new T.MeshStandardMaterial({ color: 0x9c9c9c, roughness: 0.6, metalness: 0 }));
      m0.position.set(X + 0.015, 1.5, 0.6); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-electric-conduit';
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
