// עמודי מחסום בטיילת הלידו – טיוטת qwen2.5-coder (מודל ענן), נבדקה ותוקנה ע"י קלוד
(function () {
  'use strict';
  const COUNT = 24, GAP = 1.6, R = 0.12, H = 0.8, CAP = 0.05; // מרווח 1.6 משוער
  const E = 166420, N = 636150;
  let grp = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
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
    YZW.register({ id: 'lab-promenade-bollards', order: 75,
      init(world) {
        free(grp); grp = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let g = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE; g = new T.Group(); g.name = 'lab-promenade-bollards';
          const body = track(new T.CylinderGeometry(R, R, H, 12)); body.translate(0, H / 2, 0);
          const cap = track(new T.CylinderGeometry(R * 0.85, R, CAP, 12)); cap.translate(0, H + CAP / 2, 0);
          const mB = track(new T.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.9 }));
          const mC = track(new T.MeshStandardMaterial({ color: 0x5a5852, roughness: 0.8 }));
          const a = track(new T.InstancedMesh(body, mB, COUNT)), b = track(new T.InstancedMesh(cap, mC, COUNT)), m = new T.Matrix4();
          const x0 = -(COUNT - 1) * GAP / 2;
          for (let i = 0; i < COUNT; i++) { m.makeTranslation(x0 + i * GAP, 0, 0); a.setMatrixAt(i, m); b.setMatrixAt(i, m); }
          a.castShadow = b.castShadow = true; a.receiveShadow = true; a.frustumCulled = b.frustumCulled = false;
          if (a.instanceMatrix) a.instanceMatrix.needsUpdate = true;
          if (b.instanceMatrix) b.instanceMatrix.needsUpdate = true;
          g.add(a, b);
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
          grp = g;
        } catch (_) {
          free(g, owned); grp = null;
        }
      },
      update() {}, dispose() { free(grp); grp = null; } });
  } catch (_) {}
})();
