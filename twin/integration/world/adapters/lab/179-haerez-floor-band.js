// פס אבן בין הקומות ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-floor-band), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-floor-band',
    order: 179,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const band = new T.Mesh(new T.BoxGeometry(0.03, 0.2, 14.0) /* משוער */, new T.MeshStandardMaterial({ color: 0xcfc6b0, roughness: 0.8, metalness: 0 }));
      band.position.set(X + 0.015, 3.0, 11.0); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-floor-band';
      g.add(band);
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
