// טלאי אספלט אפור ודהוי (מחומצן) בכביש רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-asphalt-oxidized-patch',
        order: 338,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(2.5 /* משוער */, 0.003 /* משוער */, 1.8 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x5d5d5a, roughness: 0.95, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const P = [[7.5, 0.0015, 40]]; // [x מהקיר, y, z] משוער
            const mesh = new T.InstancedMesh(geometry, material, P.length);
            const m4 = new T.Matrix4();
            for (let i = 0; i < P.length; i++) {
                m4.makeTranslation(X + P[i][0], P[i][1], P[i][2]);
                mesh.setMatrixAt(i, m4);
            }
            g = new T.Group();
            g.name = 'lab-haerez-asphalt-oxidized-patch';
            g.add(mesh);
            if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
            else world.scene.add(g);
        },
        dispose: function () {
            if (!g) return;
            if (g.parent) g.parent.remove(g);
            g.traverse(function (c) {
                if (c.isMesh) {
                    c.geometry.dispose();
                    c.material.dispose();
                }
            });
            g = null;
        }
    });
}());
