// לוחית אלומיניום ריקה מוברגת ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-blank-aluminium-plate), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-blank-aluminium-plate',
    order: 230,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.003, 0.08, 0.12) /* משוער */, new T.MeshStandardMaterial({ color: 0xb8bbbd, roughness: 0.4, metalness: 0.7 }));
      m0.position.set(X + 0.0015, 1.8, 0.4); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-blank-aluminium-plate';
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
