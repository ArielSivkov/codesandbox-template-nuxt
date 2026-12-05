// פס טפטוף כהה מתחת לניקוז מזגן ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-ac-drip-stain), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-ac-drip-stain',
    order: 229,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.5, 0.03) /* משוער */, new T.MeshStandardMaterial({ color: 0x7d776c, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.001, 1.6, -1.6); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-ac-drip-stain';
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
