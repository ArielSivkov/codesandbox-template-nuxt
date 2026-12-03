// ארון מונה גז וצינור גז צהוב בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-gas-meter), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-gas-meter', order: 132,
    init(world) {
      const T = THREE, X = -6.0; /* משוער */
      const box = new T.Mesh(new T.BoxGeometry(0.15, 0.5, 0.4), new T.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.4, metalness: 0.5 })); /* משוער */
      box.position.set(X + 0.075, 0.9, 9.0); /* משוער – צמוד לקיר */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.65, 12), new T.MeshStandardMaterial({ color: 0xd9b400, roughness: 0.4, metalness: 0.4 })); /* משוער */
      pipe.position.set(X + 0.05, 0.325, 9.3); /* משוער – אנכי מהקרקע, ליד הארון */
      g = new T.Group(); g.name = 'lab-haerez-gas-meter'; g.add(box, pipe);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
