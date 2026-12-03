// שני חלונות בקומת הקרקע בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-ground-windows), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-ground-windows', order: 133,
    init(world) {
      const T = THREE, X = -6.0, ZS = [10.5, 12.5], YC = 1.6; /* משוער – YC = מרכז החלון */
      const frames = new T.InstancedMesh(new T.BoxGeometry(0.06, 1.2, 1.0), new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5, metalness: 0.3 }), 2); /* משוער */
      const glass = new T.InstancedMesh(new T.BoxGeometry(0.02, 1.1, 0.9), new T.MeshStandardMaterial({ color: 0x3a4a55, roughness: 0.1, metalness: 0.3 }), 2); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, i) => {
        frames.setMatrixAt(i, m.makeTranslation(X + 0.03, YC, z)); /* משוער – המסגרת צמודה לקיר */
        glass.setMatrixAt(i, m.makeTranslation(X + 0.07, YC, z)); /* משוער – הזכוכית לפני המסגרת, בלי חפיפה */
      });
      g = new T.Group(); g.name = 'lab-haerez-ground-windows'; g.add(frames, glass);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
