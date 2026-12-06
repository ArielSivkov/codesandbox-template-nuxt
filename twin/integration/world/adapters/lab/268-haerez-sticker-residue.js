// שאריות מדבקה ישנה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-sticker-residue), נבדק ע"י קלוד. תוקן: metalness 0.8→0 (נייר). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-sticker-residue',
    order: 268,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.08, 0.1) /* משוער */, new T.MeshStandardMaterial({ color: 0xbdb6a4, roughness: 0.8, metalness: 0 }));
      m0.position.set(X + 0.001, 1.3, -2.2); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-sticker-residue';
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
