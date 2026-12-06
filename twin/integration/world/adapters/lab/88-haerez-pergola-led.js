// פרגולת עץ בחצר פרטית עם פסי לד לבן־קר, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (קורות ושלבים לא התיישרו עם העמודים).
// ראיה: צילום הלילה של אריאל (night-2026-11-30-2, לד לבן־קר בחצר). כל המידות משוער · המיקום משוער (לא נמדד). בלי מקורות אור אמיתיים – רק זוהר.
(function () {
  'use strict';
  const E = 168125, N = 632725;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-pergola-led', order: 88,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער – מלבן 4×3 מ' ממורכז
      const T = THREE, m = new T.Matrix4();
      const wood = new T.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
      const led = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 1.2 });
      const posts = new T.InstancedMesh(new T.BoxGeometry(0.12, 2.6, 0.12), wood, 4);
      [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]].forEach((p, i) => posts.setMatrixAt(i, m.makeTranslation(p[0], 1.3, p[1])));
      const beams = new T.InstancedMesh(new T.BoxGeometry(4.2, 0.15, 0.1), wood, 2);
      beams.setMatrixAt(0, m.makeTranslation(0, 2.6, -1.5)); beams.setMatrixAt(1, m.makeTranslation(0, 2.6, 1.5));
      const slats = new T.InstancedMesh(new T.BoxGeometry(0.06, 0.08, 3.2), wood, 9);
      for (let i = 0; i < 9; i++) slats.setMatrixAt(i, m.makeTranslation(-2 + i * 0.5, 2.7, 0));
      const strips = new T.InstancedMesh(new T.BoxGeometry(4.0, 0.02, 0.02), led, 2);
      strips.setMatrixAt(0, m.makeTranslation(0, 2.5, -1.5)); strips.setMatrixAt(1, m.makeTranslation(0, 2.5, 1.5));
      const inner = new T.Group(); inner.add(posts, beams, slats, strips);
      g = new T.Group(); g.name = 'lab-haerez-pergola-led'; g.add(inner);
      g.traverse(c => { if (c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
      if (hasPlace) window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (!g.userData) g.userData = {};
      g.userData.__disposed = true;
      if (g.parent) g.parent.remove(g);
      const gs = new Set(), ms = new Set(), ts = new Set();
      g.traverse(c => {
        if (c.isMesh) {
          if (c.geometry) gs.add(c.geometry);
          const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
          for (const mat of mats) if (mat) { ms.add(mat); if (mat.map) ts.add(mat.map); }
          if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose();
        }
      });
      gs.forEach(x => x.dispose && x.dispose());
      ts.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
