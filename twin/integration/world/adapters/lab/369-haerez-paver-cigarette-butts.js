// בדלי סיגריות על אבני המדרכה ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה; כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-paver-cigarette-butts',
        order: 369,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.008 /* משוער */, 0.004 /* משוער */, 0.03 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-paver-cigarette-butts';
            const L = [
                [0xe8dcc0, [[1.2, 0.004, 99], [1.8, 0.004, 99], [2.4, 0.004, 99], [1.2, 0.004, 100], [1.8, 0.004, 100], [2.4, 0.004, 100]]],
                [0xf4f2ee, [[1.2, 0.004, 101], [1.8, 0.004, 101], [2.4, 0.004, 101], [1.2, 0.004, 100.5], [1.8, 0.004, 100.5], [2.4, 0.004, 100.5]]]
            ]; // [צבע, [[x מהקיר, y, z] משוער]]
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
