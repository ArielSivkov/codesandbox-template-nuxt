// פס טחב בתחתית הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-moss-strip), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-moss-strip',
    order: 245,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.003, 0.04, 0.5) /* משוער */, new T.MeshStandardMaterial({ color: 0x4f5a3a, roughness: 1, metalness: 0 }));
      m0.position.set(X + 0.0015, 0.12, -1.6); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-moss-strip';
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
