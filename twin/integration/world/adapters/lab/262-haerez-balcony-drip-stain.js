// כתם נזילה מתחת למרפסת ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-balcony-drip-stain), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-balcony-drip-stain',
    order: 262,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.5, 0.06) /* משוער */, new T.MeshStandardMaterial({ color: 0x5e5a52, roughness: 1.0, metalness: 0 }));
      m0.position.set(X + 0.001, 4.2, 0.6); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-balcony-drip-stain';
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
