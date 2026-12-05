// תיקון צבע בהיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-paint-touchup), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-paint-touchup',
    order: 204,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.004, 0.6, 0.5) /* משוער */, new T.MeshStandardMaterial({ color: 0xe6dfcf, roughness: 1.0, metalness: 0 }));
      m0.position.set(X + 0.002, 2.3, -5.8); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-paint-touchup';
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
