// צינור טפטוף שחור לאורך תחתית הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-drip-pipe), תוקן ע"י קלוד: שורת כותרת. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-drip-pipe',
    order: 171,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pipe = new T.Mesh(new T.BoxGeometry(0.02, 0.02, 8.0), new T.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8, metalness: 0 }));
      pipe.position.set(X + 0.03 /* משוער */, 0.05 /* משוער */, 12.0 /* משוער */);

      g = new T.Group();
      g.name = 'lab-haerez-drip-pipe';
      g.add(pipe);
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
