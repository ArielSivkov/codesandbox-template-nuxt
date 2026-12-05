// חץ לבן דהוי צבוע בקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-faded-arrow), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-faded-arrow',
    order: 218,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.04, 0.25) /* משוער */, new T.MeshStandardMaterial({ color: 0xdedad0, roughness: 1.0, metalness: 0 }));
      m0.position.set(X + 0.001, 0.7, 0.3); /* משוער – צמוד לקיר */
      const m1 = new T.Mesh(new T.BoxGeometry(0.002, 0.12, 0.04) /* משוער */, new T.MeshStandardMaterial({ color: 0xdedad0, roughness: 1.0, metalness: 0 }));
      m1.position.set(X + 0.001, 0.7, 0.45); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-faded-arrow';
      g.add(m0, m1);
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
