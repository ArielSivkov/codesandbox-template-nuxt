// מנורת קיר ליד כניסת בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-wall-lamp), תוקן ונבדק ע"י קלוד (המיקום של הקבוצה נדרס ע"י YZW_placeITM – עבר לרשתות עצמן). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-wall-lamp', order: 128,
    init(world) {
      const T = THREE, X = -5.94, Z = 7.2, YB = 2.15; /* משוער */
      const box = new T.Mesh(new T.BoxGeometry(0.12, 0.22, 0.12), new T.MeshStandardMaterial({ color: 0x222222, roughness: 0.4, metalness: 0.6 })); /* משוער */
      const glass = new T.Mesh(new T.BoxGeometry(0.1, 0.16, 0.1), new T.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xfff1c8, emissiveIntensity: 0.4, roughness: 0.2 })); /* משוער */
      box.position.set(X, YB, Z);
      glass.position.set(X, YB - 0.19, Z);
      g = new T.Group(); g.name = 'lab-haerez-wall-lamp'; g.add(box, glass);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
