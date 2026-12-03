// ברז מים חיצוני וצינור על חזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-garden-tap), תוקן ע"י קלוד (הברז ריחף מטר מהקיר). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-garden-tap', order: 138,
    init(world) {
      const T = THREE, X = -6.0; /* משוער */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.5, 12), new T.MeshStandardMaterial({ color: 0x7d7d7d, roughness: 0.4, metalness: 0.5 })); /* משוער */
      const tap = new T.Mesh(new T.BoxGeometry(0.08, 0.06, 0.04), new T.MeshStandardMaterial({ color: 0xb08d3c, roughness: 0.3, metalness: 0.7 })); /* משוער */
      pipe.position.set(X + 0.025, 0.25, 15.5); /* צמוד לקיר, מהקרקע */
      tap.position.set(X + 0.05, 0.5, 15.5); /* בראש הצינור */
      g = new T.Group(); g.name = 'lab-haerez-garden-tap'; g.add(pipe, tap);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
