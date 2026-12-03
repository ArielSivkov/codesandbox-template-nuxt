// פס האטה שחור-צהוב על הכביש ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-speed-bump), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-speed-bump', order: 124,
    init(world) {
      const T = THREE, X = 4.5, Z = 18; /* משוער */
      const base = new T.Mesh(new T.BoxGeometry(5.0, 0.06, 0.5), new T.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.85, metalness: 0 })); /* משוער */
      base.position.set(X, 0.03, Z); /* משוער */
      const stripes = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.004, 0.5), new T.MeshStandardMaterial({ color: 0xe0b000, roughness: 0.7, metalness: 0 }), 5); /* משוער – פסי צבע דקים על הפס */
      const m = new T.Matrix4();
      for (let i = 0; i < 5; i++) stripes.setMatrixAt(i, m.makeTranslation(X - 2.0 + i * 1.0, 0.06 + 0.002, Z)); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-speed-bump'; g.add(base, stripes);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
