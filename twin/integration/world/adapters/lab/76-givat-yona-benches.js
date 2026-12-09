// 6 ספסלים לצד הפרגולה בגבעת יונה – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד
(function () {
  'use strict';
  const L = 1.8, D = 0.45, SH = 0.45, BR = 0.4, SL = 0.06, LEG = 0.05; // עובי מושב ורגליים משוער
  const E = 166560, N = 635790;
  const SPOTS = []; for (const x of [-4, 0, 4]) { SPOTS.push([x, 3, 1]); SPOTS.push([x, -3, -1]); } // s=+1: גב בצד +z, פונה ל־-z
  let grp = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  function free(root, extra) {
    const seen = new Set();
    const disp = o => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      if (o.map && !seen.has(o.map)) { seen.add(o.map); try { if (typeof o.map.dispose === 'function') o.map.dispose(); } catch (_) {} }
      try { if (typeof o.dispose === 'function') o.dispose(); } catch (_) {}
    };
    if (root) {
      try {
        if (!root.userData) root.userData = {};
        if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
      } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      try {
        if (typeof root.traverse === 'function') root.traverse(o => {
          if (!o) return;
          if (o.geometry) disp(o.geometry);
          const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          for (const m of ms) disp(m);
          if (o.isInstancedMesh) disp(o);
        });
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-givat-yona-benches', order: 76,
      init(world) {
        free(grp); grp = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let g = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE; g = new T.Group(); g.name = 'lab-givat-yona-benches';
          const wood = track(new T.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.85 }));
          const steel = track(new T.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.5, metalness: 0.6 }));
          const seat = track(new T.InstancedMesh(track(new T.BoxGeometry(L, SL, D)), wood, 6));
          const back = track(new T.InstancedMesh(track(new T.BoxGeometry(L, BR, SL)), wood, 6));
          const leg = track(new T.InstancedMesh(track(new T.BoxGeometry(LEG, SH, LEG)), steel, 24));
          const post = track(new T.InstancedMesh(track(new T.BoxGeometry(LEG, BR, LEG)), steel, 12));
          const m = new T.Matrix4(); let li = 0, pi = 0;
          SPOTS.forEach(([x, z, s], i) => {
            m.makeTranslation(x, SH - SL / 2, z); seat.setMatrixAt(i, m);
            const bz = z + s * (D / 2 - SL / 2);
            m.makeTranslation(x, SH + BR / 2, bz); back.setMatrixAt(i, m);
            for (const dx of [-1, 1]) {
              for (const dz of [-1, 1]) { m.makeTranslation(x + dx * (L / 2 - 0.1), SH / 2 - SL / 2, z + dz * (D / 2 - LEG)); leg.setMatrixAt(li++, m); }
              m.makeTranslation(x + dx * (L / 2 - 0.1), SH + BR / 2, bz - s * SL); post.setMatrixAt(pi++, m);
            }
          });
          for (const o of [seat, back, leg, post]) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.instanceMatrix) o.instanceMatrix.needsUpdate = true; g.add(o); }
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
          grp = g;
        } catch (_) {
          free(g, owned); grp = null;
        }
      },
      update() {}, dispose() { free(grp); grp = null; } });
  } catch (_) {}
})();
