// עמודי תאורה לאורך רחוב הארז – צילומי לילה night-2026-11-30-2 ו-3.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-lamp-posts), נבדק ע"י קלוד: הזרוע והפנס הוזזו לקצה הזרוע (במקור הפנס ישב מעל העמוד). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632700; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-lamp-posts', order: 102,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const grey = new T.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.8 });
      const poles = new T.InstancedMesh(new T.CylinderGeometry(0.07, 0.07, 6, 8), grey, 4); /* משוער */
      const arms = new T.InstancedMesh(new T.BoxGeometry(1.2, 0.06, 0.06), grey, 4); /* משוער */
      const heads = new T.InstancedMesh(new T.BoxGeometry(0.4, 0.12, 0.2),
        new T.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd27a, emissiveIntensity: 0.6, roughness: 0.2 }), 4); /* משוער */
      for (let i = 0; i < 4; i++) {
        const z = -i * 25; /* משוער */
        poles.setMatrixAt(i, m.makeTranslation(4, 3, z));
        arms.setMatrixAt(i, m.makeTranslation(3.4, 5.97, z)); /* משוער – הזרוע יוצאת לכיוון הכביש */
        heads.setMatrixAt(i, m.makeTranslation(2.9, 5.88, z)); /* משוער – מתחת לקצה הזרוע */
      }
      g = new T.Group(); g.name = 'lab-haerez-lamp-posts'; g.add(poles, arms, heads);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(x => x.dispose());
      g = null;
    } });
})();
