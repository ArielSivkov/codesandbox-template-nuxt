// מעבה מזגן על מדף בקומה השנייה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-upper-ac), תוקן ע"י קלוד (הערות בלי // – שגיאת תחביר; let בתוך const; placeITM || add הוסיף פעמיים). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-upper-ac', order: 157,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const body = new T.Mesh(new T.BoxGeometry(0.3, 0.55, 0.8), new T.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.6, metalness: 0.2 })); /* משוער */
      body.position.set(X + 0.15, 3.3, 13.75); /* משוער */
      const grille = new T.Mesh(new T.BoxGeometry(0.01, 0.4, 0.4), new T.MeshStandardMaterial({ color: 0x333333, roughness: 0.7, metalness: 0.3 })); /* משוער */
      grille.position.set(X + 0.305, 3.3, 13.55); /* משוער */
      const brackets = new T.InstancedMesh(new T.BoxGeometry(0.35, 0.04, 0.04), new T.MeshStandardMaterial({ color: 0x777777, roughness: 0.5, metalness: 0.7 }), 2); /* משוער */
      const m = new T.Matrix4();
      [13.45, 14.05].forEach((z, i) => brackets.setMatrixAt(i, m.makeTranslation(X + 0.175, 3.0, z))); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-upper-ac'; g.add(body, grille, brackets);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
