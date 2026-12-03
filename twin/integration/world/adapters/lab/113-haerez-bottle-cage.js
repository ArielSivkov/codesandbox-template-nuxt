// כלוב מחזור בקבוקי פלסטיק (רשת מתכת ולוח כתום) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-bottle-cage), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-bottle-cage', order: 113,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const X = 2.0, Z = -16, W = 1.0, H = 1.6, D = 1.0, b = 0.03; /* משוער */
      const mat = new T.MeshStandardMaterial({ color: 0xb8b8b8, roughness: 0.5, metalness: 0.7 }); /* משוער */
      const posts = new T.InstancedMesh(new T.BoxGeometry(b, H, b), mat, 4); /* משוער – 4 עמודים */
      const xBars = new T.InstancedMesh(new T.BoxGeometry(W, b, b), mat, 4); /* משוער – קורות לרוחב */
      const zBars = new T.InstancedMesh(new T.BoxGeometry(b, b, D), mat, 4); /* משוער – קורות לעומק */
      let i = 0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) posts.setMatrixAt(i++, m.makeTranslation(X + sx * W / 2, H / 2, Z + sz * D / 2)); /* משוער */
      i = 0;
      for (const y of [b / 2, H - b / 2]) for (const s2 of [-1, 1]) {
        xBars.setMatrixAt(i, m.makeTranslation(X, y, Z + s2 * D / 2)); /* משוער */
        zBars.setMatrixAt(i++, m.makeTranslation(X + s2 * W / 2, y, Z)); /* משוער */
      }
      const sign = new T.Mesh(new T.BoxGeometry(0.6, 0.2, 0.02), new T.MeshStandardMaterial({ color: 0xf07a1a, roughness: 0.6 })); /* משוער */
      sign.position.set(X, H - 0.2, Z - D / 2 - 0.02); /* משוער – על הדופן הקדמית */
      g = new T.Group(); g.name = 'lab-haerez-bottle-cage'; g.add(posts, xBars, zBars, sign);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
