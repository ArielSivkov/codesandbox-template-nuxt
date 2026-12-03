// 8 תיבות דואר על שתי רגליים, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-mailboxes), נבדק ע"י קלוד; תוקן: הרגליים היו חצי מתחת לקרקע.
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168128, N = 632709;
  let g = null;
  YZW.register({ id: 'lab-haerez-mailboxes', order: 94,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      if (!hasPlace && (!world || !world.scene || typeof world.scene.add !== 'function')) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const boxes = new T.InstancedMesh(new T.BoxGeometry(0.3, 0.25, 0.35), new T.MeshStandardMaterial({ color: 0xc7c9c8, metalness: 0.4, roughness: 0.5 }), 8);
      const legs = new T.InstancedMesh(new T.BoxGeometry(0.05, 1.0, 0.05), new T.MeshStandardMaterial({ color: 0x555555, roughness: 0.6 }), 2);
      [-0.45, -0.15, 0.15, 0.45].forEach((x, i) => {
        boxes.setMatrixAt(i, m.makeTranslation(x, 1.125, 0));
        boxes.setMatrixAt(i + 4, m.makeTranslation(x, 1.375, 0));
      });
      legs.setMatrixAt(0, m.makeTranslation(-0.55, 0.5, 0));
      legs.setMatrixAt(1, m.makeTranslation(0.55, 0.5, 0));
      g = new T.Group(); g.name = 'lab-haerez-mailboxes'; g.add(boxes, legs);
      g.traverse(c => { if (c.isInstancedMesh) c.frustumCulled = false; });
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const gs = new Set(), ms = new Set();
      g.traverse(c => { if (c.isMesh) { if (c.geometry) gs.add(c.geometry); if (c.material) ms.add(c.material); if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } });
      gs.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
