// תפס מתכת ישן שנשאר משלט ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-old-sign-bracket), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-old-sign-bracket',
    order: 239,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.02, 0.04, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x5a5f63, roughness: 0.6, metalness: 0.7 }));
      m0.position.set(X + 0.01, 3.4, -3.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-old-sign-bracket';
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
