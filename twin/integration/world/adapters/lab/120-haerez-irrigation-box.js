// תיבת מגוף השקיה ירוקה מפלסטיק במדרכה של רחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-irrigation-box), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-irrigation-box', order: 120,
    init(world) {
      const T = THREE, X = 0.9, Z = 24; /* משוער */
      const box = new T.Mesh(new T.BoxGeometry(0.45, 0.06, 0.3), new T.MeshStandardMaterial({ color: 0x2f6b34, roughness: 0.8, metalness: 0 })); /* משוער */
      box.position.set(X, 0.12 + 0.03, Z); /* משוער – על פני המדרכה */
      g = new T.Group(); g.name = 'lab-haerez-irrigation-box'; g.add(box);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
