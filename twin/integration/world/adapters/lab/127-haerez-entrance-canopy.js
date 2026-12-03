// גגון בטון מעל כניסת בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-entrance-canopy), תוקן ונבדק ע"י קלוד (החלקים היו בתוך הקיר ולא על החזית). כל המידות והמיקום משוער (לא נמדד).
// 04.12.2026 (א): המדרגה והדלת שהיו כאן הוסרו – הן כפולות ל-143 (מדרגות) ול-142 (דלת) באותו מקום, ובדיקת החפיפה נכשלה. נשאר הגגון בלבד.
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-entrance-canopy', order: 127,
    init(world) {
      const T = THREE, X = -6.0, Z = 6; /* משוער – החזית ב-x=-6, החוץ לכיוון +x */
      const canopy = new T.Mesh(new T.BoxGeometry(1.0, 0.12, 1.8), new T.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.9 })); /* משוער */
      canopy.position.set(X + 0.5, 2.56, Z);
      g = new T.Group(); g.name = 'lab-haerez-entrance-canopy'; g.add(canopy);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
