// 4 עצי רחוב בגומות העצים של רחוב הארז (lab/97) – צילום לילה night-2026-11-30-2.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-street-trees), נבדק ע"י קלוד: יושר לגומות (E 168112, כל 6 מ'), הערה משובשת תוקנה. מין ומידות משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718; // = lab/97 גומות העצים
  let g = null;
  YZW.register({ id: 'lab-haerez-street-trees', order: 99,
    init(world) {
      const T = THREE, m = new T.Matrix4(), c = new T.Color();
      const trunk = new T.InstancedMesh(new T.CylinderGeometry(0.12, 0.16, 2.5, 8), new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), 4); // משוער
      const canopy = new T.InstancedMesh(new T.SphereGeometry(1.8, 8, 6), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), 4); // משוער
      const greens = [0x2f4a2a, 0x355232, 0x2b4426, 0x3a5a33];
      for (let i = 0; i < 4; i++) {
        trunk.setMatrixAt(i, m.makeTranslation(i * 6, 1.25, 0));
        canopy.setMatrixAt(i, m.makeTranslation(i * 6, 3.6, 0));
        canopy.setColorAt(i, c.setHex(greens[i]));
      }
      g = new T.Group(); g.name = 'lab-haerez-street-trees'; g.add(trunk, canopy);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      g = null;
    } });
})();
