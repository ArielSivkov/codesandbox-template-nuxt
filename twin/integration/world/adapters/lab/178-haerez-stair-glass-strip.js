// רצועת זכוכית של חדר המדרגות ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-stair-glass-strip), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-stair-glass-strip',
    order: 178,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const frame = new T.Mesh(new T.BoxGeometry(0.05, 4.1, 0.7) /* משוער */, new T.MeshStandardMaterial({ color: 0x5a5a5a, roughness: 0.6, metalness: 0.5 }));
      frame.position.set(X + 0.01, 3.0, 9.0); /* משוער */
      const glass = new T.Mesh(new T.BoxGeometry(0.04, 4.0, 0.6) /* משוער */, new T.MeshStandardMaterial({ color: 0x8fa7b3, roughness: 0.2, metalness: 0.3 }));
      glass.position.set(X + 0.02, 3.0, 9.0); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-stair-glass-strip';
      g.add(frame, glass);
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
