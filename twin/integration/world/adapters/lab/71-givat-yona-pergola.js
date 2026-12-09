// פרגולה + מדרגות בגבעת יונה – טיוטת qwen2.5-coder (מודל ענן), תוקנה ונבדקה ע"י קלוד
// מידות לפי המפרט (לא נמדדו): משוער. גובה הרחבה מחושב מ-10 מדרגות × 0.15 מ'.
(function () {
  'use strict';
  const L = 12, W = 4, H = 2.8, POST = 0.15, SLAT_W = 0.15, SLAT_H = 0.05, SLAT_GAP = 0.4;
  const RISE = 0.15, TREAD = 0.35, STEPS = 10, PLAT = RISE * STEPS; // רחבה 1.5 מ' – משוער
  const E = 166560, N = 635790;
  function build(track) {
    const T = THREE, g = new T.Group(); g.name = 'lab-givat-yona-pergola';
    const mPost = track(new T.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5, metalness: 0.3 }));
    const mSlat = track(new T.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.8, metalness: 0 }));
    const mConc = track(new T.MeshStandardMaterial({ color: 0xa7a39b, roughness: 0.9, metalness: 0 }));
    const m4 = new T.Matrix4();
    // רחבת בטון מתחת לפרגולה
    const plat = new T.Mesh(track(new T.BoxGeometry(L, PLAT, W)), mConc); plat.position.y = PLAT / 2; g.add(plat);
    // עמודים כל 3 מ' בשני הצדדים
    const nx = Math.floor(L / 3) + 1, posts = track(new T.InstancedMesh(track(new T.BoxGeometry(POST, H, POST)), mPost, nx * 2));
    let k = 0;
    for (let i = 0; i < nx; i++) for (const z of [-W / 2 + POST / 2, W / 2 - POST / 2])
      posts.setMatrixAt(k++, m4.makeTranslation(-L / 2 + POST / 2 + i * (L - POST) / (nx - 1), PLAT + H / 2, z));
    g.add(posts);
    // קורות אורך על העמודים
    for (const z of [-W / 2 + POST / 2, W / 2 - POST / 2]) {
      const b = new T.Mesh(track(new T.BoxGeometry(L, POST, POST)), mPost); b.position.set(0, PLAT + H + POST / 2, z); g.add(b);
    }
    // שלבי עץ לרוחב כל 0.4 מ'
    const ns = Math.floor((L - SLAT_W) / SLAT_GAP) + 1, slats = track(new T.InstancedMesh(track(new T.BoxGeometry(SLAT_W, SLAT_H, W + 0.3)), mSlat, ns));
    for (let i = 0; i < ns; i++) slats.setMatrixAt(i, m4.makeTranslation(-L / 2 + SLAT_W / 2 + i * SLAT_GAP, PLAT + H + POST + SLAT_H / 2, 0));
    g.add(slats);
    // מדרגות עולות אל הרחבה מצד ‎-x
    const steps = track(new T.InstancedMesh(track(new T.BoxGeometry(TREAD, 1, W)), mConc, STEPS));
    for (let i = 0; i < STEPS; i++) {
      const h = RISE * (i + 1);
      m4.makeScale(1, h, 1).setPosition(-L / 2 - (STEPS - i - 0.5) * TREAD, h / 2, 0); steps.setMatrixAt(i, m4);
    }
    g.add(steps);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isInstancedMesh) { o.frustumCulled = false; if (o.instanceMatrix) o.instanceMatrix.needsUpdate = true; } } });
    return g;
  }
  let grp = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.InstancedMesh === 'function'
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
    YZW.register({ id: 'lab-givat-yona-pergola', order: 71,
      init(world) {
        free(grp); grp = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let built = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          built = build(track);
          if (placeFn) placeFn(built, E, N); else world.scene.add(built);
          grp = built;
        } catch (_) {
          free(built, owned); grp = null;
        }
      },
      update() {}, dispose() { free(grp); grp = null; } });
  } catch (_) {}
})();
