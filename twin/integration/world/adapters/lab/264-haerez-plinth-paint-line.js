// קו צבע בראש הסוקל ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-plinth-paint-line), נבדק ע"י קלוד. תוקן: y 0.62→0.515, צמוד לראש הסוקל (lab/146, גובה 0.5). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-plinth-paint-line',
    order: 264,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.03, 2.0) /* משוער */, new T.MeshStandardMaterial({ color: 0x8c8478, roughness: 0.9, metalness: 0 }));
      m0.position.set(X + 0.001, 0.515, -3.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-plinth-paint-line';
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
