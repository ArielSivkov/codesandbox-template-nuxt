// ארון מוני חשמל על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-wall-meter-cabinet), תוקן ע"י קלוד (let בתוך const – שגיאת תחביר; הוסרו מקטעים מיותרים בתיבות). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-wall-meter-cabinet', order: 158,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const body = new T.Mesh(new T.BoxGeometry(0.25, 0.8, 0.6), new T.MeshStandardMaterial({ color: 0xb4b6b2, roughness: 0.6, metalness: 0.4 })); /* משוער */
      body.position.set(X + 0.125, 1.0, 16.6); /* משוער */
      const win = new T.Mesh(new T.BoxGeometry(0.01, 0.15, 0.3), new T.MeshStandardMaterial({ color: 0x22282c, roughness: 0.1, metalness: 0.2 })); /* משוער */
      win.position.set(X + 0.255, 1.15, 16.6); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-wall-meter-cabinet'; g.add(body, win);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
