// שרוול גומי שחור לכניסת כבל ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-cable-entry-sleeve), נבדק ע"י קלוד. תוקן: x X+0.03→X+0.02 (צמוד לקיר). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-cable-entry-sleeve',
    order: 266,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.04, 0.05, 0.05) /* משוער */, new T.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.9, metalness: 0 }));
      m0.position.set(X + 0.02, 2.9, -0.5); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-cable-entry-sleeve';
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
