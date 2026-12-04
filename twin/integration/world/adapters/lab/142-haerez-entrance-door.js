// דלת כניסה מאלומיניום וזכוכית כהה מתחת לגגון ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-entrance-door), תוקן ע"י קלוד (הוסר סיבוב של 90° שהפך את הדלת לניצבת לקיר; 04.12 – הורמה על המדרגה העליונה, הייתה בתוך המדרגות). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-entrance-door', order: 142,
    init(world) {
      const T = THREE, X = -6.0, Y0 = 0.30; /* משוער – מישור החזית; Y0 = ראש המדרגה העליונה ב-143 (0.15+0.15), הדלת עומדת עליה */
      const frame = new T.Mesh(new T.BoxGeometry(0.06, 2.1, 1.0), new T.MeshStandardMaterial({ color: 0x8c8f91, roughness: 0.4, metalness: 0.6 })); /* משוער */
      const glass = new T.Mesh(new T.BoxGeometry(0.02, 1.9, 0.8), new T.MeshStandardMaterial({ color: 0x2a3640, roughness: 0.1, metalness: 0.3 })); /* משוער */
      const handle = new T.Mesh(new T.BoxGeometry(0.04, 0.3, 0.03), new T.MeshStandardMaterial({ color: 0xd0d0d0, roughness: 0.3, metalness: 0.8 })); /* משוער */
      frame.position.set(X + 0.03, Y0 + 1.05, 6.0); /* משוער – צמוד לקיר */
      glass.position.set(X + 0.07, Y0 + 1.1, 6.0); /* משוער – לפני המסגרת */
      handle.position.set(X + 0.1, Y0 + 1.05, 5.65); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-entrance-door'; g.add(frame, glass, handle);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
