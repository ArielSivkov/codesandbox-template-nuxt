// לוח מספר בית כחול-לבן על חזית הבניין ליד הכניסה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-house-number), תוקן ע"י קלוד (הלוח נגע בתחתית הגגון 127 – הוזז לצד הכניסה, z 7.75 (ליד מנורת הקיר 128), גובה 2.2). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-wall-house-number', order: 150,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const blue = new T.Mesh(new T.BoxGeometry(0.01, 0.2, 0.3), new T.MeshStandardMaterial({ color: 0x1c4f9c, roughness: 0.5, metalness: 0.2 })); /* משוער */
      const white = new T.Mesh(new T.BoxGeometry(0.004, 0.1, 0.18), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })); /* משוער */
      blue.position.set(X + 0.005, 2.2, 7.75); /* משוער */
      white.position.set(X + 0.012, 2.2, 7.75); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-wall-house-number'; g.add(blue, white);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
