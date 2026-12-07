// טיפות זפת כהות על שולי המדרכה ברחוב הארז (אחרי עבודות איטום).
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-bitumen-drips',
        order: 326,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.05 /* משוער */, 0.003 /* משוער */, 0.05 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const P = [[1.5, 12], [1.5, 12.3], [1.5, 12.7]];
            const mesh = new T.InstancedMesh(geometry, material, P.length);
            const m4 = new T.Matrix4();
            for (let i = 0; i < P.length; i++) {
                m4.makeTranslation(X + P[i][0], 0.002, P[i][1]);
                mesh.setMatrixAt(i, m4);
            }
            g = new T.Group();
            g.name = 'lab-haerez-bitumen-drips';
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
