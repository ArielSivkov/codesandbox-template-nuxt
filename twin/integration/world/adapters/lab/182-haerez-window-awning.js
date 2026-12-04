// סוכך בד ירוק מעל חלון ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-window-awning), נבדק ע"י קלוד: z הוזז מ-6.0 ל-12.0 (חפף לגגון הכניסה 127). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-window-awning',
    order: 182,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m = new T.Mesh(new T.BoxGeometry(0.6, 0.05, 1.4) /* משוער */, new T.MeshStandardMaterial({ color: 0x3d6b4f, roughness: 0.9, metalness: 0 }));
      m.position.set(X + 0.3, 2.55, 12.0); /* משוער */
      g = new T.Group();
      g.name = 'lab-haerez-window-awning';
      g.add(m);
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
