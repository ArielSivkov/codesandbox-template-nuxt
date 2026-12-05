// תפס צינור חלוד ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-rusty-bracket), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-rusty-bracket',
    order: 222,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.03, 0.04, 0.02) /* משוער */, new T.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.8, metalness: 0.6 }));
      m0.position.set(X + 0.015, 0.3, -5.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-rusty-bracket';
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
