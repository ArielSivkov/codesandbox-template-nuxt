// צרור אזיקונים שחורים על כבל ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-cable-tie-bundle), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-cable-tie-bundle',
    order: 214,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.02, 0.03, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, metalness: 0 }));
      m0.position.set(X + 0.01, 2.6, -1.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-cable-tie-bundle';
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
