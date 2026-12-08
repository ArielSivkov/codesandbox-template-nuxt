// פתיתי צבע אדום-לבן שנשרו מאבן השפה אל הכביש ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה כותרת; כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-road-curb-paint-flakes',
        order: 362,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.02 /* משוער */, 0.002 /* משוער */, 0.02 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-road-curb-paint-flakes';
            const L = [[0xb83a2e, [[3.7, 0.001, 94], [3.8, 0.001, 94.5], [3.9, 0.001, 95]]], [0xe8e6e0, [[3.75, 0.001, 94.2], [3.85, 0.001, 94.8]]]]; // [צבע, [[x מהקיר, y, z] משוער]]
            const m4 = new T.Matrix4();
            for (let j = 0; j < L.length; j++) {
                const material = new T.MeshStandardMaterial({ color: L[j][0], roughness: 1.0, metalness: 0 });
                material.polygonOffset = true;
                material.polygonOffsetFactor = -2;
                material.polygonOffsetUnits = -2;
                const P = L[j][1];
                const mesh = new T.InstancedMesh(geometry, material, P.length);
                for (let i = 0; i < P.length; i++) {
                    m4.makeTranslation(X + P[i][0], P[i][1], P[i][2]);
                    mesh.setMatrixAt(i, m4);
                }
                g.add(mesh);
            }
            if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
            else world.scene.add(g);
        },
        dispose: function () {
            if (!g) return;
            if (g.parent) g.parent.remove(g);
            let geo = null;
            g.traverse(function (c) {
                if (c.isMesh) { geo = c.geometry; c.material.dispose(); }
            });
            if (geo) geo.dispose();
            g = null;
        }
    });
}());
