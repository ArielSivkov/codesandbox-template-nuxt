// נקודות זפת מבריקות שנפלטו מהאספלט ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-asphalt-tar-bleed-dots',
        order: 387,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.05 /* משוער */, 0.002 /* משוער */, 0.05 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-asphalt-tar-bleed-dots';
            const L = [[0x141414, [[4.8, 0.001, 157], [5.3, 0.001, 157.4], [6.0, 0.001, 156.8], [6.6, 0.001, 157.2], [7.2, 0.001, 157.6]]]]; // [צבע, [[x מהקיר, y, z] משוער]]
            const m4 = new T.Matrix4();
            for (let j = 0; j < L.length; j++) {
                const material = new T.MeshStandardMaterial({ color: L[j][0], roughness: 0.3, metalness: 0.1 });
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
